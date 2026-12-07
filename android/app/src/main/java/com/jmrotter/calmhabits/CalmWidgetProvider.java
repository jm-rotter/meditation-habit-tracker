package com.jmrotter.calmhabits;

import android.app.AppOpsManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.os.Process;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Home-screen widget: what's next (with its time), today's minutes / focus / habits / screen time, goals on track and
 * last night's sleep, plus Task / Focus / Sleep shortcuts. Taller sizes add up to 3 open habits; tapping one opens
 * calmhabits://habit?id=… which ticks it (amount habits add a step). Short sizes drop the title.
 */
public class CalmWidgetProvider extends AppWidgetProvider {

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("widget", Context.MODE_PRIVATE); }

    static void refreshAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, CalmWidgetProvider.class));
        for (int id : ids) render(c, m, id);
    }

    private static PendingIntent link(Context c, String path, int code) {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("calmhabits://" + path), c, MainActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(c, code, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static boolean usageAccess(Context c) {
        AppOpsManager ops = (AppOpsManager) c.getSystemService(Context.APP_OPS_SERVICE);
        return ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), c.getPackageName()) == AppOpsManager.MODE_ALLOWED;
    }

    private static String span(long ms) {
        long m = ms / 60000;
        return m >= 60 ? (m / 60) + "h " + (m % 60) + "m" : m + "m";
    }

    /** min height (dp): below COMPACT_DP (the declared minHeight) drop the title row; above BASE_DP fit one 36dp habit row per ROW_DP, up to 3 */
    private static final int COMPACT_DP = 110, BASE_DP = 150, ROW_DP = 36;

    private static void line(RemoteViews v, int id, String text) {
        v.setTextViewText(id, text);
        v.setViewVisibility(id, text.isEmpty() ? View.GONE : View.VISIBLE);
    }

    private static final int[] HABIT_ROWS = { R.id.w_habit1, R.id.w_habit2, R.id.w_habit3 };

    /** habitsList holds JSON [{ id, label }] (see src/native.js updateWidget); each row ticks its habit */
    private static void habitRows(Context c, RemoteViews v, String json, int fit) {
        JSONArray rows = new JSONArray();
        try { rows = new JSONArray(json); } catch (JSONException ignored) {}
        for (int i = 0; i < HABIT_ROWS.length; i++) {
            JSONObject r = rows.optJSONObject(i);
            String hid = r == null ? "" : r.optString("id", ""), label = r == null ? "" : r.optString("label", "");
            int vid = HABIT_ROWS[i];
            if (i >= fit || hid.isEmpty() || label.isEmpty()) { v.setViewVisibility(vid, View.GONE); continue; }
            line(v, vid, "○  " + label);
            v.setContentDescription(vid, "Tick " + label);
            v.setOnClickPendingIntent(vid, link(c, "habit?id=" + Uri.encode(hid), 20 + i));
        }
    }

    private static String join(String a, String b) { return a.isEmpty() ? b : b.isEmpty() ? a : a + "  ·  " + b; }

    @Override
    public void onUpdate(Context c, AppWidgetManager mgr, int[] ids) {
        for (int id : ids) render(c, mgr, id);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager mgr, int id, Bundle options) {
        render(c, mgr, id);
    }

    private static void render(Context c, AppWidgetManager mgr, int id) {
        SharedPreferences p = prefs(c);
        boolean fresh = BlockerPrefs.today().equals(p.getString("date", ""));
        int minutes = fresh ? p.getInt("minutes", 0) : 0;
        int goal = Math.max(1, p.getInt("goal", 10));
        int focus = fresh ? p.getInt("focus", 0) : 0;
        int hd = fresh ? p.getInt("habitsDone", 0) : 0, ht = p.getInt("habitsTotal", 0);
        int streak = p.getInt("streak", 0);
        long screen = -1;
        if (usageAccess(c)) { try { screen = UsageMath.todayTotal(c); } catch (Exception ignored) {} }
        int height = mgr.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0);
        boolean compact = height > 0 && height < COMPACT_DP;
        int fit = Math.max(0, Math.min(HABIT_ROWS.length, (height - BASE_DP) / ROW_DP));

        StringBuilder s = new StringBuilder();
        if (compact) s.append("🔥 ").append(streak).append("  ·  ");
        s.append("🧘 ").append(minutes).append("/").append(goal).append(" min");
        if (focus > 0) s.append("  ·  🎯 ").append(focus).append("m");
        if (ht > 0) s.append("  ·  ✅ ").append(hd).append("/").append(ht);
        if (screen >= 0) s.append("  ·  📱 ").append(span(screen));

        // next: a timed item until it ends, else the top untimed task; a timed item that has ended is dropped
        String next = fresh ? p.getString("next", "") : "", at = fresh ? p.getString("nextAt", "") : "";
        int left = fresh ? p.getInt("tasksLeft", 0) : 0;
        String nextLine = "";
        if (!at.isEmpty() && System.currentTimeMillis() >= p.getLong("nextEnd", 0)) next = "";
        if (!next.isEmpty()) nextLine = "Next: " + (at.isEmpty() ? "" : at + " ") + next + (left > 1 ? "  (+" + (left - 1) + ")" : "");
        else if (left > 0) nextLine = left + (left == 1 ? " task" : " tasks") + " left today";
        String day = fresh ? join(p.getString("goalsLine", ""), p.getString("sleepLine", "")) : "";
        String habits = fresh && fit > 0 ? p.getString("habitsList", "[]") : "[]";

        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_calm);
        v.setViewVisibility(R.id.w_head, compact ? View.GONE : View.VISIBLE);
        v.setTextViewText(R.id.w_streak, "🔥 " + streak);
        v.setTextViewText(R.id.w_stats, s.toString());
        line(v, R.id.w_next, nextLine);
        line(v, R.id.w_day, day);
        habitRows(c, v, habits, fit);
        v.setViewVisibility(R.id.w_progress, compact ? View.GONE : View.VISIBLE);
        v.setProgressBar(R.id.w_progress, 100, Math.min(100, minutes * 100 / goal), false);
        v.setOnClickPendingIntent(R.id.w_root, link(c, "home", 10));
        v.setOnClickPendingIntent(R.id.w_breathe, link(c, "add", 11));
        v.setOnClickPendingIntent(R.id.w_focus, link(c, "focus", 12));
        v.setOnClickPendingIntent(R.id.w_sleep, link(c, "sleep", 13));
        mgr.updateAppWidget(id, v);
    }
}
