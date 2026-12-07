package com.jmrotter.calmhabits;

import android.Manifest;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;

import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import org.json.JSONArray;

import java.util.Calendar;

/**
 * Step counter readings for habits that tick themselves (src/steps.js turns them into daily steps).
 * Only the cumulative TYPE_STEP_COUNTER value is read, on app resume, after a reboot (BootReceiver) and by one
 * alarm at 23:50 (exact when the app may set exact alarms, as for the focus timer). No foreground service, no
 * Google Fit or Health Connect, no network: readings stay in SharedPreferences (the newest 500) and go to the web app on request.
 * JS: isAvailable() -> { available }, hasPermission() -> { granted }, requestPermission({ settings? }) -> { granted },
 * getSamples() -> { samples: [{ ts, total }] } oldest first.
 */
@CapacitorPlugin(
    name = "Steps",
    permissions = { @Permission(alias = "activity", strings = { Manifest.permission.ACTIVITY_RECOGNITION }) }
)
public class StepsPlugin extends Plugin {
    static final String ACTION_TICK = "com.jmrotter.calmhabits.STEPS_TICK";
    private static final String PREFS = "steps";
    private static final int MAX = 500;
    // a reading this soon after the last one on the same day replaces it, unless the counter dropped (a reboot)
    private static final long MERGE_MS = 2 * 60000L;
    private static final long TIMEOUT_MS = 4000L;

    @Override
    public void load() {
        schedule(getContext());
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        read(getContext(), null);
    }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        JSObject r = new JSObject();
        r.put("available", sensor(getContext()) != null);
        call.resolve(r);
    }

    @PluginMethod
    public void hasPermission(PluginCall call) {
        resolveGranted(call);
    }

    /** settings: true opens the app's settings page when Android no longer shows the dialog ("don't ask again") */
    @PluginMethod
    public void requestPermission(PluginCall call) {
        Context c = getContext();
        if (permitted(c)) { resolveGranted(call); return; }
        SharedPreferences p = prefs(c);
        boolean blocked = p.getBoolean("asked", false) && getActivity() != null
            && !ActivityCompat.shouldShowRequestPermissionRationale(getActivity(), Manifest.permission.ACTIVITY_RECOGNITION);
        if (blocked) {
            if (Boolean.TRUE.equals(call.getBoolean("settings", false))) {
                try {
                    getActivity().startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", c.getPackageName(), null)));
                } catch (Exception ignored) {}
            }
            resolveGranted(call);
            return;
        }
        p.edit().putBoolean("asked", true).apply();
        requestPermissionForAlias("activity", call, "permissionDone");
    }

    @PermissionCallback
    private void permissionDone(PluginCall call) {
        if (permitted(getContext())) { read(getContext(), null); schedule(getContext()); }
        resolveGranted(call);
    }

    /** takes a fresh reading first, so today's steps are current */
    @PluginMethod
    public void getSamples(PluginCall call) {
        read(getContext(), () -> {
            JSArray out = new JSArray();
            JSONArray a = stored(getContext());
            for (int i = 0; i < a.length(); i++) {
                JSONArray s = a.optJSONArray(i);
                if (s == null) continue;
                JSObject o = new JSObject();
                o.put("ts", s.optLong(0));
                o.put("total", s.optLong(1));
                out.put(o);
            }
            JSObject r = new JSObject();
            r.put("samples", out);
            call.resolve(r);
        });
    }

    private void resolveGranted(PluginCall call) {
        JSObject r = new JSObject();
        r.put("granted", permitted(getContext()));
        call.resolve(r);
    }

    // ---- shared with BootReceiver ----

    static Sensor sensor(Context c) {
        SensorManager sm = (SensorManager) c.getSystemService(Context.SENSOR_SERVICE);
        return sm == null ? null : sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER);
    }

    /** ACTIVITY_RECOGNITION is a runtime permission from Android 10 (API 29); below that the counter needs none */
    static boolean permitted(Context c) {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.Q
            || ContextCompat.checkSelfPermission(c, Manifest.permission.ACTIVITY_RECOGNITION) == PackageManager.PERMISSION_GRANTED;
    }

    /**
     * Reads the counter once and stores it; `done` (may be null) runs on the main thread afterwards, also when there
     * is no sensor, no permission or no answer within a few seconds.
     */
    static void read(Context ctx, Runnable done) {
        Context c = ctx.getApplicationContext();
        SensorManager sm = (SensorManager) c.getSystemService(Context.SENSOR_SERVICE);
        Sensor s = sm == null ? null : sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER);
        Handler h = new Handler(Looper.getMainLooper());
        if (s == null || !permitted(c)) { if (done != null) h.post(done); return; }
        final boolean[] over = { false };
        final SensorEventListener[] ref = new SensorEventListener[1];
        final Runnable finish = () -> {
            if (over[0]) return;
            over[0] = true;
            try { sm.unregisterListener(ref[0]); } catch (Exception ignored) {}
            if (done != null) done.run();
        };
        ref[0] = new SensorEventListener() {
            @Override
            public void onSensorChanged(SensorEvent e) {
                if (over[0] || e.values == null || e.values.length == 0) return;
                record(c, (long) e.values[0]);
                h.removeCallbacksAndMessages(null);
                finish.run();
            }

            @Override
            public void onAccuracyChanged(Sensor sensor, int accuracy) {}
        };
        boolean ok;
        try { ok = sm.registerListener(ref[0], s, SensorManager.SENSOR_DELAY_NORMAL, h); } catch (Exception e) { ok = false; }
        if (!ok) { over[0] = true; if (done != null) h.post(done); return; }
        h.postDelayed(finish, TIMEOUT_MS);
    }

    static synchronized void record(Context c, long total) {
        if (total < 0) return;
        long now = System.currentTimeMillis();
        JSONArray a = stored(c);
        int n = a.length();
        JSONArray last = n > 0 ? a.optJSONArray(n - 1) : null;
        if (last != null && now - last.optLong(0) < MERGE_MS && sameDay(last.optLong(0), now) && total >= last.optLong(1)) a.remove(n - 1);
        JSONArray s = new JSONArray();
        s.put(now);
        s.put(total);
        a.put(s);
        while (a.length() > MAX) a.remove(0);
        prefs(c).edit().putString("samples", a.toString()).apply();
    }

    /**
     * One alarm at 23:50 so each day ends with a reading, even when the app isn't opened. Exact when allowed (an
     * inexact one can come hours late, after midnight); it moves to tomorrow only once 23:50 has passed.
     */
    static void schedule(Context ctx) {
        Context c = ctx.getApplicationContext();
        if (sensor(c) == null) return;
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        Calendar at = Calendar.getInstance();
        at.set(Calendar.HOUR_OF_DAY, 23);
        at.set(Calendar.MINUTE, 50);
        at.set(Calendar.SECOND, 0);
        at.set(Calendar.MILLISECOND, 0);
        if (at.getTimeInMillis() <= System.currentTimeMillis()) at.add(Calendar.DAY_OF_YEAR, 1);
        Intent i = new Intent(c, BootReceiver.class).setAction(ACTION_TICK);
        PendingIntent pi = PendingIntent.getBroadcast(c, 7450, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        try {
            if (Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms()) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at.getTimeInMillis(), pi);
            else am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at.getTimeInMillis(), pi);
        } catch (Exception ignored) {}
    }

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static JSONArray stored(Context c) {
        try { return new JSONArray(prefs(c).getString("samples", "[]")); } catch (Exception e) { return new JSONArray(); }
    }

    private static boolean sameDay(long a, long b) {
        Calendar x = Calendar.getInstance(), y = Calendar.getInstance();
        x.setTimeInMillis(a);
        y.setTimeInMillis(b);
        return x.get(Calendar.YEAR) == y.get(Calendar.YEAR) && x.get(Calendar.DAY_OF_YEAR) == y.get(Calendar.DAY_OF_YEAR);
    }
}
