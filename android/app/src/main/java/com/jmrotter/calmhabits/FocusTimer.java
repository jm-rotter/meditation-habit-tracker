package com.jmrotter.calmhabits;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;

import androidx.core.app.NotificationCompat;

/**
 * Focus-timer alarms that work with the screen off: an ongoing lock-screen countdown while a
 * round runs, and an exact alarm that rings + vibrates when it ends. When a focus round ends the
 * receiver starts the break countdown by itself, so the app does not need to be open.
 */
public class FocusTimer extends BroadcastReceiver {
    static final String CH_RUN = "focus_run", CH_DONE = "focus_done";
    static final int ID_RUN = 7401, ID_DONE = 7402;

    private static void channels(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm.getNotificationChannel(CH_RUN) == null) {
            NotificationChannel ch = new NotificationChannel(CH_RUN, "Focus timer", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("Countdown while a focus round or break runs");
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
        if (nm.getNotificationChannel(CH_DONE) == null) {
            NotificationChannel ch = new NotificationChannel(CH_DONE, "Focus round finished", NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("Rings when a focus round or break ends");
            ch.enableVibration(true);
            ch.setVibrationPattern(new long[]{0, 400, 200, 400});
            ch.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION),
                    new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            nm.createNotificationChannel(ch);
        }
    }

    private static PendingIntent openApp(Context c) {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("calmhabits://focusrun"), c, MainActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(c, 20, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static final int RC_FOCUS = 21, RC_BREAK = 22;
    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("focus_timer", Context.MODE_PRIVATE); }

    /** Focus and break use separate alarms, so scheduling a break never overwrites a pending "round done" alarm. */
    private static PendingIntent alarmIntent(Context c, String phase, Intent extras) {
        Intent i = new Intent(c, FocusTimer.class);
        if (extras != null) i.putExtras(extras);
        int rc = "break".equals(phase) ? RC_BREAK : RC_FOCUS;
        return PendingIntent.getBroadcast(c, rc, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static void setAlarm(Context c, long at, PendingIntent pi) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms()) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
        else am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
    }

    /** Show the countdown and set an exact alarm for endAt. phase = "focus" | "break". Safe to call repeatedly. */
    static synchronized void schedule(Context c, long endAt, String phase, String label, int round, int breakMin) {
        channels(c);
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        SharedPreferences p = prefs(c);
        boolean focus = "focus".equals(phase);
        long now = System.currentTimeMillis();

        if (focus) {
            if (endAt != p.getLong("focusEndAt", 0)) nm.cancel(ID_DONE); // a new round: clear the old "done" message
            p.edit().putLong("focusEndAt", endAt).putString("focusLabel", label).putInt("focusRound", round).putInt("focusBreak", breakMin)
                    .putLong("breakEndAt", 0).apply();
            am.cancel(alarmIntent(c, "break", null));
        } else {
            // The app moved on to the break. If the focus round really ran out (rather than being finished
            // early in the app) and its alarm has not rung yet, announce it now instead of losing it.
            long fEnd = p.getLong("focusEndAt", 0);
            if (fEnd > 0 && fEnd <= now + 2000 && !notified(c, "focus", fEnd))
                notifyDone(c, "focus", p.getInt("focusRound", round), p.getInt("focusBreak", 0), fEnd);
            am.cancel(alarmIntent(c, "focus", null));
            p.edit().putLong("focusEndAt", 0).putLong("breakEndAt", endAt).putInt("focusRound", round).apply();
        }

        if (endAt <= now && notified(c, phase, endAt)) return; // already rang for this ending

        NotificationCompat.Builder b = new NotificationCompat.Builder(c, CH_RUN)
                .setSmallIcon(R.drawable.ic_stat_calm)
                .setContentTitle(focus ? "Focus · round " + round : "Break")
                .setContentText(focus ? label : "Stretch, breathe, look away from screens")
                .setWhen(endAt).setShowWhen(true).setUsesChronometer(true).setChronometerCountDown(true)
                .setOngoing(true).setOnlyAlertOnce(true).setSilent(true)
                .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setContentIntent(openApp(c));
        try { nm.notify(ID_RUN, b.build()); } catch (SecurityException ignored) {}

        Intent extras = new Intent();
        extras.putExtra("phase", phase); extras.putExtra("label", label);
        extras.putExtra("round", round); extras.putExtra("breakMin", breakMin); extras.putExtra("endAt", endAt);
        setAlarm(c, endAt, alarmIntent(c, phase, extras));
    }

    static synchronized void cancel(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        am.cancel(alarmIntent(c, "focus", null));
        am.cancel(alarmIntent(c, "break", null));
        SharedPreferences p = prefs(c);
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        nm.cancel(ID_RUN);
        // The app may notice a phase ending a moment before the alarm does. If so, ring now
        // instead of silently dropping the alarm.
        long now = System.currentTimeMillis(), fEnd = p.getLong("focusEndAt", 0), bEnd = p.getLong("breakEndAt", 0);
        boolean rang = false;
        if (fEnd > 0 && fEnd <= now + 2000) { notifyDone(c, "focus", p.getInt("focusRound", 1), 0, fEnd); rang = true; }
        else if (bEnd > 0 && bEnd <= now + 2000) { notifyDone(c, "break", p.getInt("focusRound", 1), 0, bEnd); rang = true; }
        p.edit().putLong("focusEndAt", 0).putLong("breakEndAt", 0).apply();
        if (!rang) nm.cancel(ID_DONE);
    }

    private static boolean notified(Context c, String phase, long endAt) {
        return (phase + ":" + endAt).equals(prefs(c).getString("lastNotified", ""));
    }

    /** Ring + vibrate once for the end of a focus round or a break. */
    private static void notifyDone(Context c, String phase, int round, int breakMin, long endAt) {
        if (notified(c, phase, endAt)) return;
        prefs(c).edit().putString("lastNotified", phase + ":" + endAt).apply();
        boolean focus = "focus".equals(phase);
        String title = focus ? "Focus round " + round + " done 🎯" : "Break over";
        String text = focus ? (breakMin > 0 ? "Study session finished. Take a " + breakMin + " min break." : "Study session finished. Nice work.")
                : "Open Calm Habits to start round " + (round + 1) + ".";
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, CH_DONE)
                .setSmallIcon(R.drawable.ic_stat_calm)
                .setContentTitle(title).setContentText(text)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setVibrate(new long[]{0, 400, 200, 400})
                .setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION))
                .setAutoCancel(true).setContentIntent(openApp(c));
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        try { nm.notify(ID_DONE, b.build()); } catch (SecurityException ignored) {}
    }

    @Override
    public void onReceive(Context c, Intent i) {
        synchronized (FocusTimer.class) {
            channels(c);
            String phase = i.getStringExtra("phase");
            if (phase == null) return;
            String label = i.getStringExtra("label");
            int round = i.getIntExtra("round", 1), breakMin = i.getIntExtra("breakMin", 0);
            long endAt = i.getLongExtra("endAt", System.currentTimeMillis());
            SharedPreferences p = prefs(c);
            boolean focus = "focus".equals(phase);
            // ignore an alarm that no longer matches the session (ended or rescheduled in the app)
            if (endAt != p.getLong(focus ? "focusEndAt" : "breakEndAt", 0)) return;
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            nm.cancel(ID_RUN);
            notifyDone(c, phase, round, breakMin, endAt);
            if (!focus) { p.edit().putLong("breakEndAt", 0).apply(); return; }
            // chain the break countdown so it runs even if the app is closed
            long breakEnd = endAt + breakMin * 60_000L;
            if (breakMin > 0 && breakEnd > System.currentTimeMillis()) schedule(c, breakEnd, "break", label, round, 0);
            else p.edit().putLong("focusEndAt", 0).apply();
        }
    }
}
