package com.jmrotter.calmhabits;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.provider.Settings;

import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;

import org.json.JSONObject;

import java.util.Calendar;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

/**
 * Watches which app comes to the foreground (via usage events) and shows a mindful
 * pause screen before user-chosen apps. Runs as a low-priority foreground service.
 */
public class BlockerService extends Service {
    static volatile boolean running = false;
    private static final String CHANNEL = "blocker";
    private static final int NOTIF_ID = 7301;
    private static final long TICK_MS = 700;

    private HandlerThread thread;
    private Handler handler;
    private UsageStatsManager usm;
    private String fg = null;          // current foreground package
    private String fgClass = null;     // ... and its activity (tells Gemini apart from Google search)
    private long lastQuery = 0;
    private long lastLaunch = 0;
    private String lastLaunchPkg = null;
    private Map<String, Long> usageCache = null;
    private long usageAt = 0;
    private Set<String> usageSet = null; // packages the cache covers

    static void start(Context c) {
        Intent i = new Intent(c, BlockerService.class);
        if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i);
    }
    static void stop(Context c) { c.stopService(new Intent(c, BlockerService.class)); }

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override
    public void onCreate() {
        super.onCreate();
        usm = (UsageStatsManager) getSystemService(Context.USAGE_STATS_SERVICE);
        thread = new HandlerThread("blocker"); thread.start();
        handler = new Handler(thread.getLooper());
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        int type = Build.VERSION.SDK_INT >= 34 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE : 0;
        ServiceCompat.startForeground(this, NOTIF_ID, buildNotification(), type);
        if (!running) { running = true; lastQuery = System.currentTimeMillis() - 10_000; handler.post(tick); }
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        running = false;
        handler.removeCallbacksAndMessages(null);
        thread.quitSafely();
        super.onDestroy();
    }

    private Notification buildNotification() {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Mindful app blocker", NotificationManager.IMPORTANCE_MIN);
            ch.setDescription("Keeps the mindful pause running");
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
        Intent open = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse("calmhabits://blocker"), this, MainActivity.class);
        PendingIntent pi = PendingIntent.getActivity(this, 1, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        return new NotificationCompat.Builder(this, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat_calm)
                .setContentTitle("Mindful pause is on")
                .setContentText("A breathing pause will appear before your chosen apps")
                .setOngoing(true).setPriority(NotificationCompat.PRIORITY_MIN)
                .setContentIntent(pi).build();
    }

    private final Runnable tick = new Runnable() {
        @Override public void run() {
            try { check(); } catch (Exception ignored) {}
            if (running) handler.postDelayed(this, TICK_MS);
        }
    };

    private void check() {
        if (!Settings.canDrawOverlays(this)) return;
        BlockerPrefs.Parsed pc = BlockerPrefs.parsed(this);
        if (!pc.cfg.optBoolean("enabled", false)) return;
        long now = System.currentTimeMillis();
        JSONObject apps = pc.apps;
        Set<String> watched = pc.watched; // chosen apps + packages enforced by goals

        // advance foreground tracking with new events
        UsageEvents ev = usm.queryEvents(lastQuery, now);
        UsageEvents.Event e = new UsageEvents.Event();
        String prev = fg;
        while (ev.hasNextEvent()) {
            ev.getNextEvent(e);
            if (e.getEventType() == 1) {
                String pkg = e.getPackageName();
                if (!pkg.equals(fg) && watched.contains(pkg) && !getPackageName().equals(prev)) BlockerPrefs.bump(this, pkg, "opens");
                prev = pkg;
                fg = pkg; fgClass = e.getClassName();
            } else if (e.getEventType() == 16) { fg = null; fgClass = null; }
        }
        lastQuery = now;
        if (fg == null || fg.equals(getPackageName()) || !watched.contains(fg)) return;
        if (PauseActivity.visible || NotebookActivity.visible) return;
        if (fg.equals(lastLaunchPkg) && now - lastLaunch < 2500) return; // debounce
        if (pc.notebook && BlockerPrefs.gemini(fg, fgClass)) { notebook(pc.cfg, now); return; }

        JSONObject cfg = pc.cfg;
        JSONObject app = apps.optJSONObject(fg); // null when only a goal watches this app
        boolean focus = app != null && cfg.optBoolean("strictFocus", true) && BlockerPrefs.focusUntil(this) > now;
        if (!focus && BlockerPrefs.allowUntil(this, fg) > now) return;
        Calendar cal = Calendar.getInstance();
        BlockerPrefs.Block win = focus ? null : pc.window(fg, cal);

        // daily limits: the app's own limit, then goal limits shared by their apps (same usage cache)
        int limitMin = app == null ? 0 : app.optInt("limit", 0);
        long used = 0;
        String goalText = win == null ? "" : win.text;
        if (limitMin > 0) used = usageFor(fg, watched, now);
        boolean overLimit = limitMin > 0 && used >= limitMin * 60_000L;
        if (!focus && win == null && !overLimit) {
            for (BlockerPrefs.Block l : pc.limits) {
                if (!l.pkgs.contains(fg) || !l.today(cal)) continue;
                long u = 0;
                for (String p : l.pkgs) u += usageFor(p, watched, now);
                if (u >= l.minutes * 60_000L) { overLimit = true; used = u; limitMin = l.minutes; goalText = l.text; break; }
            }
        }

        String mode;
        if (focus) mode = "focus";
        else if (win != null) mode = "window";
        else if (overLimit) mode = "limit";
        else if (app == null) return; // goal-only app, nothing holding right now
        else if (app.optString("when").equals("batch")) return; // outside its blocked windows: a check time
        else if (app.optString("when").equals("new") && NotifWatch.connected()) {
            // something new (a message, a call, a tapped notification): open freely and stay out of the way
            if (NotifWatch.fresh(fg)) { BlockerPrefs.allow(this, fg, now + cfg.optInt("allowMin", 10) * 60_000L); return; }
            mode = "quiet";
        }
        else mode = "pause";

        lastLaunch = now; lastLaunchPkg = fg;
        BlockerPrefs.bump(this, fg, "pauses");
        Intent i = new Intent(this, PauseActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_ANIMATION | Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS)
                .putExtra("pkg", fg)
                .putExtra("label", app != null ? app.optString("label", fg) : labelOf(fg))
                .putExtra("mode", mode)
                .putExtra("pauseSec", cfg.optInt("pauseSec", 6))
                .putExtra("allowMin", cfg.optInt("allowMin", 10))
                .putExtra("usedMin", (int) (used / 60_000L))
                .putExtra("limitMin", limitMin)
                .putExtra("opens", BlockerPrefs.count(this, fg, "opens"))
                .putExtra("goal", goalText)
                .putExtra("until", win == null ? "" : win.toText)
                .putExtra("once", BlockerPrefs.count(this, fg, "once"));
        startActivity(i);
    }

    private void notebook(JSONObject cfg, long now) {
        if (BlockerPrefs.allowUntil(this, BlockerPrefs.NOTEBOOK) > now) return;
        lastLaunch = now; lastLaunchPkg = fg;
        BlockerPrefs.bump(this, BlockerPrefs.NOTEBOOK, "pauses");
        startActivity(new Intent(this, NotebookActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_ANIMATION | Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS)
                .putExtra("waitSec", Math.max(10, cfg.optInt("pauseSec", 6)))
                .putExtra("allowMin", cfg.optInt("allowMin", 10))
                .putExtra("saved", BlockerPrefs.count(this, BlockerPrefs.NOTEBOOK, "saved")));
    }

    private String labelOf(String pkg) {
        try {
            PackageManager pm = getPackageManager();
            return pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString();
        } catch (Exception ex) { return pkg; }
    }

    /** today's usage for a package, cached for 60s to keep polling cheap */
    private long usageFor(String pkg, Set<String> watched, long now) {
        if (usageCache == null || now - usageAt > 60_000 || !watched.equals(usageSet)) {
            usageSet = new HashSet<>(watched);
            usageCache = UsageMath.todayUsage(this, usageSet);
            usageAt = now;
        }
        Long v = usageCache.get(pkg);
        return v == null ? 0 : v;
    }
}
