package com.jmrotter.calmhabits;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Persistent blocker config, allow-windows and daily stats (shared by service, pause screen and plugin). */
final class BlockerPrefs {
    private BlockerPrefs() {}
    static SharedPreferences p(Context c) { return c.getSharedPreferences("blocker", Context.MODE_PRIVATE); }

    static JSONObject config(Context c) {
        try { return new JSONObject(p(c).getString("config", "{}")); } catch (Exception e) { return new JSONObject(); }
    }
    static void setConfig(Context c, JSONObject cfg) { p(c).edit().putString("config", cfg.toString()).apply(); }
    static boolean enabled(Context c) { return config(c).optBoolean("enabled", false); }

    /** {pkg -> {label, limit}} for the chosen apps */
    static JSONObject appMap(Context c) {
        JSONObject out = new JSONObject();
        JSONArray a = config(c).optJSONArray("apps");
        if (a == null) return out;
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            if (o != null) try { out.put(o.optString("pkg"), o); } catch (Exception ignored) {}
        }
        return out;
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
