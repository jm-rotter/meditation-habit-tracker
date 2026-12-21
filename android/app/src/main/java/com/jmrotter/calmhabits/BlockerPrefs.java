package com.jmrotter.calmhabits;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Date;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/** Persistent blocker config, allow-windows and daily stats (shared by service, pause screen and plugin). */
final class BlockerPrefs {
    private BlockerPrefs() {}
    static SharedPreferences p(Context c) { return c.getSharedPreferences("blocker", Context.MODE_PRIVATE); }

    static JSONObject config(Context c) {
        try { return new JSONObject(p(c).getString("config", "{}")); } catch (Exception e) { return new JSONObject(); }
    }
    static void setConfig(Context c, JSONObject cfg) { p(c).edit().putString("config", cfg.toString()).apply(); }
    static boolean enabled(Context c) { return config(c).optBoolean("enabled", false); }

    // Question notebook: Gemini runs inside the Google app, so only its assistant screens count, not Google search
    static final String NOTEBOOK = "gemini"; // key for its allow-window and stats
    static final String GSA = "com.google.android.googlequicksearchbox", BARD = "com.google.android.apps.bard";
    static boolean gemini(String pkg, String cls) { return BARD.equals(pkg) || (GSA.equals(pkg) && cls != null && cls.contains(".assistant.")); }

    /** saved questions wait here until the app takes them: [{ id, at, text, status: open | asked }] */
    static synchronized void addQuestion(Context c, String text, String status) {
        try {
            JSONArray a = new JSONArray(p(c).getString("questions", "[]"));
            long now = System.currentTimeMillis();
            JSONObject o = new JSONObject();
            o.put("id", "q" + now); o.put("at", now); o.put("text", text); o.put("status", status);
            a.put(o);
            while (a.length() > 200) a.remove(0);
            p(c).edit().putString("questions", a.toString()).apply();
        } catch (Exception ignored) {}
    }
    static synchronized String takeQuestions(Context c) {
        String s = p(c).getString("questions", "[]");
        p(c).edit().remove("questions").commit();
        return s;
    }

    /** {pkg -> {label, limit}} for the chosen apps */
    static JSONObject appMap(Context c) { return appMap(config(c)); }
    static JSONObject appMap(JSONObject cfg) {
        JSONObject out = new JSONObject();
        JSONArray a = cfg.optJSONArray("apps");
        if (a == null) return out;
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            if (o != null) try { out.put(o.optString("pkg"), o); } catch (Exception ignored) {}
        }
        return out;
    }

    /** A goal rule enforced by the blocker: a time window ("no Instagram before 11:00") or a shared daily limit. */
    static final class Block {
        final Set<String> pkgs = new HashSet<>();
        int from = -1, to = -1, minutes = 0; // minutes of day for windows; daily minutes for limits
        Set<Integer> days = null;             // 0 = Sunday; null = every day
        String text = "", toText = "";

        private boolean on(int dow) { return days == null || days.contains(dow); }
        /** window holding now? to < from wraps past midnight and belongs to the day it started */
        boolean activeAt(Calendar c) {
            if (from < 0 || to < 0 || from == to) return false;
            int now = c.get(Calendar.HOUR_OF_DAY) * 60 + c.get(Calendar.MINUTE), dow = c.get(Calendar.DAY_OF_WEEK) - 1;
            if (from < to) return now >= from && now < to && on(dow);
            return (now >= from && on(dow)) || (now < to && on((dow + 6) % 7));
        }
        boolean today(Calendar c) { return on(c.get(Calendar.DAY_OF_WEEK) - 1); }
    }

    /** Parsed config, cached by its JSON string so the 700 ms tick doesn't re-parse it. */
    static final class Parsed {
        final JSONObject cfg, apps;
        final List<Block> windows = new ArrayList<>(), limits = new ArrayList<>();
        final Set<String> watched = new HashSet<>(); // chosen apps + every goal-enforced package (+ Gemini for the notebook)
        final boolean notebook;
        Parsed(JSONObject cfg) {
            this.cfg = cfg;
            apps = appMap(cfg);
            for (java.util.Iterator<String> it = apps.keys(); it.hasNext(); ) watched.add(it.next());
            notebook = cfg.optBoolean("notebook", false);
            if (notebook) { watched.add(GSA); watched.add(BARD); }
            read(cfg.optJSONArray("windows"), windows, true);
            read(cfg.optJSONArray("limits"), limits, false);
        }
        private void read(JSONArray a, List<Block> out, boolean window) {
            if (a == null) return;
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.optJSONObject(i);
                if (o == null) continue;
                Block b = new Block();
                JSONArray p = o.optJSONArray("pkgs");
                if (p != null) for (int j = 0; j < p.length(); j++) { String s = p.optString(j, ""); if (!s.isEmpty()) b.pkgs.add(s); }
                JSONArray d = o.optJSONArray("days");
                if (d != null) { b.days = new HashSet<>(); for (int j = 0; j < d.length(); j++) b.days.add(d.optInt(j, -1)); }
                b.text = o.optString("text", "");
                if (window) { b.from = hm(o.optString("from", "")); b.to = hm(o.optString("to", "")); b.toText = o.optString("to", ""); if (b.from < 0 || b.to < 0) continue; }
                else { b.minutes = o.optInt("minutes", 0); if (b.minutes <= 0) continue; }
                if (b.pkgs.isEmpty()) continue;
                out.add(b); watched.addAll(b.pkgs);
            }
        }
        /** the first window holding for pkg now, or null */
        Block window(String pkg, Calendar c) {
            for (Block b : windows) if (b.pkgs.contains(pkg) && b.activeAt(c)) return b;
            return null;
        }
    }
    private static String parsedSrc = null;
    private static Parsed parsed = null;
    static synchronized Parsed parsed(Context c) {
        String s = p(c).getString("config", "{}");
        if (parsed == null || !s.equals(parsedSrc)) {
            JSONObject cfg;
            try { cfg = new JSONObject(s); } catch (Exception e) { cfg = new JSONObject(); }
            parsed = new Parsed(cfg); parsedSrc = s;
        }
        return parsed;
    }
    /** "HH:MM" -> minutes of day (24:00 allowed as end of day), or -1 */
    static int hm(String s) {
        try {
            String[] p = s.split(":");
            int h = Integer.parseInt(p[0]), m = Integer.parseInt(p[1]);
            return p.length == 2 && h >= 0 && m >= 0 && m < 60 && h * 60 + m <= 24 * 60 ? h * 60 + m : -1;
        } catch (Exception e) { return -1; }
    }

    static long allowUntil(Context c, String pkg) { return p(c).getLong("allow_" + pkg, 0); }
    static void allow(Context c, String pkg, long until) { p(c).edit().putLong("allow_" + pkg, until).apply(); }
    static long focusUntil(Context c) { return p(c).getLong("focusUntil", 0); }
    static void setFocusUntil(Context c, long until) { p(c).edit().putLong("focusUntil", until).apply(); }

    static String today() { return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date()); }

    /** stats JSON: { days: { "yyyy-MM-dd": { pkg: { opens, pauses, closed, opened } } } } — kept for 60 days */
    static synchronized void bump(Context c, String pkg, String field) {
        try {
            JSONObject root = new JSONObject(p(c).getString("stats", "{\"days\":{}}"));
            JSONObject days = root.optJSONObject("days"); if (days == null) { days = new JSONObject(); root.put("days", days); }
            String d = today();
            JSONObject day = days.optJSONObject(d); if (day == null) { day = new JSONObject(); days.put(d, day); }
            JSONObject app = day.optJSONObject(pkg); if (app == null) { app = new JSONObject(); day.put(pkg, app); }
            app.put(field, app.optInt(field, 0) + 1);
            if (days.length() > 60) {
                String oldest = null;
                for (java.util.Iterator<String> it = days.keys(); it.hasNext(); ) { String k = it.next(); if (oldest == null || k.compareTo(oldest) < 0) oldest = k; }
                if (oldest != null) days.remove(oldest);
            }
            p(c).edit().putString("stats", root.toString()).apply();
        } catch (Exception ignored) {}
    }
    static int count(Context c, String pkg, String field) {
        try {
            JSONObject day = new JSONObject(p(c).getString("stats", "{\"days\":{}}")).getJSONObject("days").optJSONObject(today());
            JSONObject app = day == null ? null : day.optJSONObject(pkg);
            return app == null ? 0 : app.optInt(field, 0);
        } catch (Exception e) { return 0; }
    }
    static String statsJson(Context c) { return p(c).getString("stats", "{\"days\":{}}"); }
}
