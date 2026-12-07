package com.jmrotter.calmhabits;

import android.app.AlarmManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.appcompat.app.AlertDialog;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * How the app was installed, and the exact-alarm permission the focus timer needs to ring on time.
 * Play builds must not offer APK downloads or updates; sideloaded builds may.
 */
@CapacitorPlugin(name = "AppInfo")
public class AppInfoPlugin extends Plugin {
    /** set when we sent the user to the alarm setting; on return a running focus/break alarm is re-armed as exact */
    private boolean rearmOnResume = false;

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        if (!rearmOnResume || !exactAllowed(getContext())) return;
        rearmOnResume = false;
        Context c = getContext();
        SharedPreferences p = c.getSharedPreferences("focus_timer", Context.MODE_PRIVATE);
        long now = System.currentTimeMillis(), fEnd = p.getLong("focusEndAt", 0), bEnd = p.getLong("breakEndAt", 0);
        int round = p.getInt("focusRound", 1);
        try {
            if (fEnd > now + 1000) FocusTimer.schedule(c, fEnd, "focus", p.getString("focusLabel", "Focus"), round, p.getInt("focusBreak", 0));
            else if (bEnd > now + 1000) FocusTimer.schedule(c, bEnd, "break", p.getString("focusLabel", "Focus"), round, 0);
        } catch (Exception ignored) {}
    }

    /** { source: 'play' | 'sideload', installer: package name or '' } */
    @PluginMethod
    public void installSource(PluginCall call) {
        String inst = installer(getContext());
        JSObject o = new JSObject();
        o.put("source", "com.android.vending".equals(inst) || "com.google.android.feedback".equals(inst) ? "play" : "sideload");
        o.put("installer", inst == null ? "" : inst);
        call.resolve(o);
    }

    @SuppressWarnings("deprecation")
    static String installer(Context c) {
        try {
            PackageManager pm = c.getPackageManager();
            if (Build.VERSION.SDK_INT >= 30) return pm.getInstallSourceInfo(c.getPackageName()).getInstallingPackageName();
            return pm.getInstallerPackageName(c.getPackageName());
        } catch (Exception e) { return null; }
    }

    static boolean exactAllowed(Context c) {
        if (Build.VERSION.SDK_INT < 31) return true;
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        return am != null && am.canScheduleExactAlarms();
    }

    /** { granted } — false only on Android 12+ when "Alarms & reminders" is off for this app. */
    @PluginMethod
    public void exactAlarmStatus(PluginCall call) {
        JSObject o = new JSObject();
        o.put("granted", exactAllowed(getContext()));
        call.resolve(o);
    }

    @PluginMethod
    public void openExactAlarmSettings(PluginCall call) {
        openAlarmSettings();
        call.resolve();
    }

    private void openAlarmSettings() {
        Context c = getContext();
        rearmOnResume = true;
        Intent i = Build.VERSION.SDK_INT >= 31
                ? new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + c.getPackageName()))
                : new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + c.getPackageName()));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try { c.startActivity(i); }
        catch (Exception e) {
            Intent d = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + c.getPackageName()));
            d.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try { c.startActivity(d); } catch (Exception ignored) {}
        }
    }

    /**
     * Explain and offer the "Alarms & reminders" setting. Resolves { granted, prompted }:
     * prompted = a dialog was shown, opened = the user chose to open settings.
     * Without the permission the focus timer still works, it just uses an inexact alarm that may ring a little late.
     */
    @PluginMethod
    public void promptExactAlarm(PluginCall call) {
        if (exactAllowed(getContext()) || getActivity() == null) {
            JSObject o = new JSObject(); o.put("granted", exactAllowed(getContext())); o.put("prompted", false); o.put("opened", false);
            call.resolve(o);
            return;
        }
        getActivity().runOnUiThread(() -> {
            final boolean[] done = { false };
            final java.util.function.Consumer<Boolean> finish = opened -> {
                if (done[0]) return;
                done[0] = true;
                JSObject o = new JSObject(); o.put("granted", false); o.put("prompted", true); o.put("opened", opened);
                call.resolve(o);
            };
            try {
                new AlertDialog.Builder(getActivity())
                        .setTitle("Ring right on time?")
                        .setMessage("To ring the moment a focus round ends, Calm Habits needs \"Alarms & reminders\". Without it the timer still works, but the alarm may ring a little late.")
                        .setPositiveButton("Open settings", (d, w) -> { openAlarmSettings(); finish.accept(true); })
                        .setNegativeButton("Not now", (d, w) -> finish.accept(false))
                        .setOnDismissListener(d -> finish.accept(false))
                        .show();
            } catch (Exception e) { finish.accept(false); }
        });
    }
}
