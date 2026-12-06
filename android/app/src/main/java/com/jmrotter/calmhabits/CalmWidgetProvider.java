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
import android.os.Process;
import android.widget.RemoteViews;

/** Home-screen widget: today's minutes, focus, habits and screen time + Breathe / Focus / Sleep shortcuts. */
public class CalmWidgetProvider extends AppWidgetProvider {

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("widget", Context.MODE_PRIVATE); }

    static void refreshAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, CalmWidgetProvider.class));
        if (ids.length > 0) new CalmWidgetProvider().onUpdate(c, m, ids);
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

    @Override
    public void onUpdate(Context c, AppWidgetManager mgr, int[] ids) {
        SharedPreferences p = prefs(c);
        boolean fresh = BlockerPrefs.today().equals(p.getString("date", ""));
        int minutes = fresh ? p.getInt("minutes", 0) : 0;
        int goal = Math.max(1, p.getInt("goal", 10));
        int focus = fresh ? p.getInt("focus", 0) : 0;
        int hd = fresh ? p.getInt("habitsDone", 0) : 0, ht = p.getInt("habitsTotal", 0);
        int streak = p.getInt("streak", 0);
        long screen = -1;
        if (usageAccess(c)) { try { screen = UsageMath.todayTotal(c); } catch (Exception ignored) {} }

        StringBuilder s = new StringBuilder();
        s.append("🧘 ").append(minutes).append("/").append(goal).append(" min");
        if (focus > 0) s.append("  ·  🎯 ").append(focus).append("m");
        if (ht > 0) s.append("  ·  ✅ ").append(hd).append("/").append(ht);
        if (screen >= 0) s.append("\n📱 ").append(span(screen)).append(" screen time today");
        String next = fresh ? p.getString("next", "") : "";
        int left = fresh ? p.getInt("tasksLeft", 0) : 0;
        if (!next.isEmpty()) s.append("\n▶ ").append(next).append(left > 1 ? "  (+" + (left - 1) + ")" : "");

        for (int id : ids) {
            RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_calm);
            v.setTextViewText(R.id.w_streak, "🔥 " + streak);
            v.setTextViewText(R.id.w_stats, s.toString());
            v.setProgressBar(R.id.w_progress, 100, Math.min(100, minutes * 100 / goal), false);
            v.setOnClickPendingIntent(R.id.w_root, link(c, "home", 10));
            v.setOnClickPendingIntent(R.id.w_breathe, link(c, "add", 11));
            v.setOnClickPendingIntent(R.id.w_focus, link(c, "focus", 12));
            v.setOnClickPendingIntent(R.id.w_sleep, link(c, "sleep", 13));
            mgr.updateAppWidget(id, v);
        }
    }
}
