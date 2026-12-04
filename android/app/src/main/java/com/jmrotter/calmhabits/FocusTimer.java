package com.jmrotter.calmhabits;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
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

    private static PendingIntent alarmIntent(Context c, Intent extras) {
        Intent i = new Intent(c, FocusTimer.class);
        if (extras != null) i.putExtras(extras);
        return PendingIntent.getBroadcast(c, 21, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    /** Show the countdown and set an exact alarm for endAt. phase = "focus" | "break". */
    static void schedule(Context c, long endAt, String phase, String label, int round, int breakMin) {
        channels(c);
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        nm.cancel(ID_DONE);
        boolean focus = "focus".equals(phase);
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
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        PendingIntent pi = alarmIntent(c, extras);
        if (Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms()) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endAt, pi);
        else am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endAt, pi);
    }

    static void cancel(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        am.cancel(alarmIntent(c, null));
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        nm.cancel(ID_RUN);
        nm.cancel(ID_DONE);
    }

    @Override
    public void onReceive(Context c, Intent i) {
        channels(c);
        String phase = i.getStringExtra("phase");
        String label = i.getStringExtra("label");
        int round = i.getIntExtra("round", 1), breakMin = i.getIntExtra("breakMin", 0);
        long endAt = i.getLongExtra("endAt", System.currentTimeMillis());
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        nm.cancel(ID_RUN);
        boolean focus = "focus".equals(phase);
        String title = focus ? "Round " + round + " done 🎯" : "Break over";
        String text = focus ? (breakMin > 0 ? "Nice work. Take a " + breakMin + " min break." : "Nice work.") : "Open Calm Habits to start round " + (round + 1) + ".";
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, CH_DONE)
                .setSmallIcon(R.drawable.ic_stat_calm)
                .setContentTitle(title).setContentText(text)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setVibrate(new long[]{0, 400, 200, 400})
                .setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION))
                .setAutoCancel(true).setContentIntent(openApp(c));
        try { nm.notify(ID_DONE, b.build()); } catch (SecurityException ignored) {}
        // chain the break countdown so it runs even if the app is closed
        if (focus && breakMin > 0) {
            long breakEnd = endAt + breakMin * 60_000L;
            if (breakEnd > System.currentTimeMillis()) {
                schedule(c, breakEnd, "break", label, round, 0);
                try { nm.notify(ID_DONE, b.build()); } catch (SecurityException ignored) {} // schedule() cleared it
            }
        }
    }
}
