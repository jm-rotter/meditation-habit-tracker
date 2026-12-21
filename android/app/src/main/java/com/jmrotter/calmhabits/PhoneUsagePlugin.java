package com.jmrotter.calmhabits;

import android.app.AppOpsManager;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.os.Process;
import android.provider.Settings;
import android.util.Base64;
import android.view.WindowManager;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Reads on-device app usage (UsageStatsManager) so the web UI can analyse screen time.
 * Nothing leaves the device. Requires the user to grant "Usage access" in system settings.
 */
@CapacitorPlugin(name = "PhoneUsage")
public class PhoneUsagePlugin extends Plugin {
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private static final long HOUR = 3600_000L;
    private static final long MICRO_SESSION_MS = 30_000L;
    private static final long APP_HOURLY_MIN_MS = 60_000L;   // per-app hourly only for apps used over 1 min that day
    private static final long SCREEN_OFF_MIN_MS = 20 * 60_000L; // screen-off gaps (night and day): 20 min or more
    private static final int SCREEN_OFF_MAX = 72;             // per day: 24h / 20 min, so no gap is ever dropped

    // UsageEvents.Event ids (several are not exposed as public constants on every API level)
    private static final int EV_RESUMED = 1;          // ACTIVITY_RESUMED / MOVE_TO_FOREGROUND
    private static final int EV_PAUSED = 2;           // ACTIVITY_PAUSED / MOVE_TO_BACKGROUND
    private static final int EV_SCREEN_ON = 15;       // SCREEN_INTERACTIVE
    private static final int EV_SCREEN_OFF = 16;      // SCREEN_NON_INTERACTIVE
    private static final int EV_KEYGUARD_HIDDEN = 18; // unlock

    private boolean hasAccess() {
        Context ctx = getContext();
        AppOpsManager ops = (AppOpsManager) ctx.getSystemService(Context.APP_OPS_SERVICE);
        int mode = ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.getPackageName());
        return mode == AppOpsManager.MODE_ALLOWED;
    }

    @PluginMethod
    public void hasAccess(PluginCall call) {
        JSObject r = new JSObject();
        r.put("granted", hasAccess());
        call.resolve(r);
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }

    @PluginMethod
    public void keepAwake(PluginCall call) {
        final boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        });
        call.resolve();
    }

    /** getUsage({ days: 14, icons: true }) -> { days: [...], apps: {...} } */
    @PluginMethod
    public void getUsage(final PluginCall call) {
        if (!hasAccess()) { call.reject("Usage access not granted", "NO_ACCESS"); return; }
        final int days = Math.max(1, Math.min(31, call.getInt("days", 14)));
        final boolean icons = Boolean.TRUE.equals(call.getBoolean("icons", true));
        executor.execute(() -> {
            try { call.resolve(compute(days, icons)); }
            catch (Exception e) { call.reject("Failed to read usage: " + e.getMessage()); }
        });
    }

    private Set<String> launcherPackages() {
        Set<String> s = new HashSet<>();
        Intent home = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME);
        List<ResolveInfo> l = getContext().getPackageManager().queryIntentActivities(home, 0);
        for (ResolveInfo r : l) s.add(r.activityInfo.packageName);
        s.add("com.android.systemui");
        s.add("android");
        return s;
    }

    private static final class Day {
        long total, night, longest;
        int unlocks, screenOns, micro, sessions;
        long firstOn = -1, lastOff = -1;
        final long[] hourly = new long[24];
        final Map<String, Long> apps = new HashMap<>();
        final Map<String, Integer> launches = new HashMap<>();
        final Map<String, Long> firstUse = new HashMap<>();     // package -> first foreground ms this day
        final Map<String, long[]> appHourly = new HashMap<>();  // package -> 24 hourly ms buckets
        final ArrayList<long[]> screenOff = new ArrayList<>();  // [start, end] gaps, see addScreenOff
    }

    private JSObject compute(int numDays, boolean wantIcons) {
        Context ctx = getContext();
        UsageStatsManager usm = (UsageStatsManager) ctx.getSystemService(Context.USAGE_STATS_SERVICE);
        Set<String> ignore = launcherPackages();

        Calendar c = Calendar.getInstance();
        c.set(Calendar.HOUR_OF_DAY, 0); c.set(Calendar.MINUTE, 0); c.set(Calendar.SECOND, 0); c.set(Calendar.MILLISECOND, 0);
        long todayStart = c.getTimeInMillis();
        c.add(Calendar.DAY_OF_YEAR, -(numDays - 1));
        long start = c.getTimeInMillis();
        long end = System.currentTimeMillis();

        // day buckets by local calendar day
        long[] dayStarts = new long[numDays + 1];
        Calendar d = Calendar.getInstance(); d.setTimeInMillis(start);
        for (int i = 0; i <= numDays; i++) { dayStarts[i] = d.getTimeInMillis(); d.add(Calendar.DAY_OF_YEAR, 1); }
        Day[] buckets = new Day[numDays];
        for (int i = 0; i < numDays; i++) buckets[i] = new Day();

        UsageEvents events = usm.queryEvents(start, end);
        UsageEvents.Event e = new UsageEvents.Event();
        Map<String, Long> open = new HashMap<>();   // package -> resume timestamp
        String lastFg = null;
        long screenOnAt = -1;
        long screenOffAt = -1;
        long earliestSeen = Long.MAX_VALUE;

        while (events.hasNextEvent()) {
            events.getNextEvent(e);
            long t = e.getTimeStamp();
            if (t < earliestSeen) earliestSeen = t;
            int type = e.getEventType();
            String pkg = e.getPackageName();
            switch (type) {
                case EV_RESUMED:
                    if (ignore.contains(pkg)) break;
                    if (!open.containsKey(pkg)) {
                        open.put(pkg, t);
                        if (!pkg.equals(lastFg)) addLaunch(buckets, dayStarts, t, pkg);
                    }
                    lastFg = pkg;
                    break;
                case EV_PAUSED:
                    Long s = open.remove(pkg);
                    if (s != null) addInterval(buckets, dayStarts, pkg, s, t);
                    break;
                case EV_SCREEN_ON:
                    if (screenOffAt > 0) addScreenOff(buckets, dayStarts, screenOffAt, t);
                    screenOffAt = -1;
                    screenOnAt = t;
                    Day dOn = bucketFor(buckets, dayStarts, t);
                    if (dOn != null) { dOn.screenOns++; if (dOn.firstOn < 0) dOn.firstOn = t; }
                    break;
                case EV_SCREEN_OFF:
                    for (Map.Entry<String, Long> en : open.entrySet()) addInterval(buckets, dayStarts, en.getKey(), en.getValue(), t);
                    open.clear(); lastFg = null;
                    Day dOff = bucketFor(buckets, dayStarts, t);
                    if (dOff != null) {
                        dOff.lastOff = t;
                        if (screenOnAt > 0) {
                            long len = t - screenOnAt;
                            dOff.sessions++;
                            if (len < MICRO_SESSION_MS) dOff.micro++;
                            if (len > dOff.longest) dOff.longest = len;
                        }
                    }
                    screenOnAt = -1;
                    if (screenOffAt < 0) screenOffAt = t; // repeated OFFs: the gap began at the first one
                    break;
                case EV_KEYGUARD_HIDDEN:
                    // an unlock means the screen is on, even if the SCREEN_INTERACTIVE event was lost
                    if (screenOffAt > 0) { addScreenOff(buckets, dayStarts, screenOffAt, t); screenOffAt = -1; }
                    Day dK = bucketFor(buckets, dayStarts, t);
                    if (dK != null) dK.unlocks++;
                    break;
                default: break;
            }
        }
        for (Map.Entry<String, Long> en : open.entrySet()) addInterval(buckets, dayStarts, en.getKey(), en.getValue(), end);

        // ---- build JSON ----
        PackageManager pm = ctx.getPackageManager();
        Map<String, Long> totals = new HashMap<>();
        JSArray daysOut = new JSArray();
        for (int i = 0; i < numDays; i++) {
            Day b = buckets[i];
            boolean dataAvailable = dayStarts[i + 1] > earliestSeen; // the OS only keeps a limited history
            JSObject o = new JSObject();
            Calendar dc = Calendar.getInstance(); dc.setTimeInMillis(dayStarts[i]);
            o.put("date", String.format("%04d-%02d-%02d", dc.get(Calendar.YEAR), dc.get(Calendar.MONTH) + 1, dc.get(Calendar.DAY_OF_MONTH)));
            o.put("available", dataAvailable);
            o.put("partial", dayStarts[i] == todayStart);
            o.put("totalMs", b.total);
            o.put("nightMs", b.night);
            o.put("unlocks", b.unlocks);
            o.put("screenOns", b.screenOns);
            o.put("sessions", b.sessions);
            o.put("micro", b.micro);
            o.put("longestMs", b.longest);
            o.put("firstOn", b.firstOn);
            o.put("lastOff", b.lastOff);
            JSArray h = new JSArray(); for (long v : b.hourly) h.put(v);
            o.put("hourly", h);
            JSArray off = new JSArray();
            java.util.Collections.sort(b.screenOff, (x, y) -> Long.compare(x[0], y[0]));
            for (long[] g : b.screenOff) { JSArray p = new JSArray(); p.put(g[0]); p.put(g[1]); off.put(p); }
            o.put("screenOff", off);
            JSObject apps = new JSObject();
            for (Map.Entry<String, Long> en : b.apps.entrySet()) {
                if (en.getValue() < 1000) continue;
                JSObject a = new JSObject();
                a.put("ms", en.getValue());
                Integer l = b.launches.get(en.getKey());
                a.put("launches", l == null ? 0 : l);
                Long fu = b.firstUse.get(en.getKey());
                a.put("firstUse", fu == null ? -1 : fu);
                long[] ah = b.appHourly.get(en.getKey());
                if (ah != null && en.getValue() >= APP_HOURLY_MIN_MS) {
                    JSArray ahj = new JSArray(); for (long v : ah) ahj.put(v);
                    a.put("hourly", ahj);
                }
                apps.put(en.getKey(), a);
                totals.merge(en.getKey(), en.getValue(), Long::sum);
            }
            o.put("apps", apps);
            daysOut.put(o);
        }

        JSObject appMeta = new JSObject();
        // metadata + icons only for apps that were actually used, icons for the heaviest 40
        java.util.ArrayList<Map.Entry<String, Long>> sorted = new java.util.ArrayList<>(totals.entrySet());
        java.util.Collections.sort(sorted, (x, y) -> Long.compare(y.getValue(), x.getValue()));
        int n = 0;
        for (Map.Entry<String, Long> en : sorted) {
            String pkg = en.getKey();
            JSObject m = new JSObject();
            try {
                ApplicationInfo ai = pm.getApplicationInfo(pkg, 0);
                m.put("label", String.valueOf(pm.getApplicationLabel(ai)));
                m.put("cat", ai.category); // ApplicationInfo.CATEGORY_* (-1 = undefined)
                m.put("system", (ai.flags & ApplicationInfo.FLAG_SYSTEM) != 0);
                if (wantIcons && n < 40) m.put("icon", iconB64(pm.getApplicationIcon(ai)));
            } catch (Exception ex) {
                m.put("label", pkg); m.put("cat", -1);
            }
            m.put("self", pkg.equals(ctx.getPackageName()));
            appMeta.put(pkg, m);
            n++;
        }

        JSObject out = new JSObject();
        out.put("days", daysOut);
        out.put("apps", appMeta);
        out.put("generatedAt", end);
        return out;
    }

    private static Day bucketFor(Day[] buckets, long[] dayStarts, long t) {
        for (int i = 0; i < buckets.length; i++) if (t >= dayStarts[i] && t < dayStarts[i + 1]) return buckets[i];
        return null;
    }

    private static void addLaunch(Day[] buckets, long[] dayStarts, long t, String pkg) {
        Day b = bucketFor(buckets, dayStarts, t);
        if (b != null) b.launches.merge(pkg, 1, Integer::sum);
    }

    /** Adds [from,to) to per-day, per-hour, per-app and night totals, splitting at hour boundaries. */
    private static void addInterval(Day[] buckets, long[] dayStarts, String pkg, long from, long to) {
        if (to <= from) return;
        long t = from;
        while (t < to) {
            Calendar c = Calendar.getInstance(); c.setTimeInMillis(t);
            int hour = c.get(Calendar.HOUR_OF_DAY);
            c.set(Calendar.MINUTE, 0); c.set(Calendar.SECOND, 0); c.set(Calendar.MILLISECOND, 0);
            c.add(Calendar.HOUR_OF_DAY, 1);
            long next = Math.min(to, c.getTimeInMillis());
            long len = next - t;
            Day b = bucketFor(buckets, dayStarts, t);
            if (b != null) {
                b.total += len;
                b.hourly[hour] += len;
                if (hour < 5) b.night += len; // 00:00-05:00
                b.apps.merge(pkg, len, Long::sum);
                b.firstUse.merge(pkg, t, Math::min);
                long[] ah = b.appHourly.get(pkg);
                if (ah == null) { ah = new long[24]; b.appHourly.put(pkg, ah); }
                ah[hour] += len;
            }
            t = next;
        }
    }

    /**
     * Records a screen-off gap [from,to) in the day it started, if it lasted 20 min or more, at any time of day:
     * night gaps feed the sleep estimate, daytime ones focus detection (focusDetect.js).
     * Keeps the longest SCREEN_OFF_MAX per day.
     */
    private static void addScreenOff(Day[] buckets, long[] dayStarts, long from, long to) {
        if (to - from < SCREEN_OFF_MIN_MS) return;
        Day b = bucketFor(buckets, dayStarts, from);
        if (b == null) return;
        long len = to - from;
        if (b.screenOff.size() >= SCREEN_OFF_MAX) {
            int min = 0;
            for (int i = 1; i < b.screenOff.size(); i++) {
                long[] g = b.screenOff.get(i), m = b.screenOff.get(min);
                if (g[1] - g[0] < m[1] - m[0]) min = i;
            }
            long[] m = b.screenOff.get(min);
            if (m[1] - m[0] >= len) return;
            b.screenOff.remove(min);
        }
        b.screenOff.add(new long[]{from, to});
    }

    // ---------------- app list (for the blocker picker) ----------------
    @PluginMethod
    public void listApps(final PluginCall call) {
        executor.execute(() -> {
            try {
                PackageManager pm = getContext().getPackageManager();
                Intent li = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
                List<ResolveInfo> l = pm.queryIntentActivities(li, 0);
                Set<String> seen = new HashSet<>();
                JSArray arr = new JSArray();
                for (ResolveInfo r : l) {
                    String pkg = r.activityInfo.packageName;
                    if (pkg.equals(getContext().getPackageName()) || !seen.add(pkg)) continue;
                    JSObject o = new JSObject();
                    o.put("pkg", pkg);
                    o.put("label", String.valueOf(r.loadLabel(pm)));
                    try { o.put("icon", iconB64(r.loadIcon(pm))); } catch (Exception ignored) { o.put("icon", ""); }
                    arr.put(o);
                }
                JSObject out = new JSObject(); out.put("apps", arr); call.resolve(out);
            } catch (Exception e) { call.reject("Failed to list apps: " + e.getMessage()); }
        });
    }

    // ---------------- mindful blocker ----------------
    @PluginMethod
    public void blockerStatus(PluginCall call) {
        JSObject r = new JSObject();
        r.put("overlay", Settings.canDrawOverlays(getContext()));
        r.put("usage", hasAccess());
        r.put("running", BlockerService.running);
        r.put("notif", NotifWatch.granted(getContext()));
        call.resolve(r);
    }

    /** Notification access, for "only when something's new" (NotifWatch) */
    @PluginMethod
    public void openNotifSettings(PluginCall call) {
        Context c = getContext();
        Intent i = Build.VERSION.SDK_INT >= 30
                ? new Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS).putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME,
                    new android.content.ComponentName(c, NotifWatch.class).flattenToString())
                : new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try { c.startActivity(i); }
        catch (Exception e) { c.startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
        call.resolve();
    }

    /** questions saved on the notebook screen since the last call; the app keeps them from here on */
    @PluginMethod
    public void takeQuestions(PluginCall call) {
        try { JSObject r = new JSObject(); r.put("questions", new JSArray(BlockerPrefs.takeQuestions(getContext()))); call.resolve(r); }
        catch (Exception e) { call.reject(e.getMessage()); }
    }

    /** evening review: copy the question, let Gemini through for a few minutes and open it */
    @PluginMethod
    public void askGemini(PluginCall call) {
        Context c = getContext();
        String text = call.getString("text", "");
        android.content.ClipboardManager cm = (android.content.ClipboardManager) c.getSystemService(Context.CLIPBOARD_SERVICE);
        if (cm != null && !text.isEmpty()) cm.setPrimaryClip(android.content.ClipData.newPlainText("Question", text));
        BlockerPrefs.allow(c, BlockerPrefs.NOTEBOOK, System.currentTimeMillis() + BlockerPrefs.config(c).optInt("allowMin", 10) * 60_000L);
        PackageManager pm = c.getPackageManager();
        Intent i = pm.getLaunchIntentForPackage(BlockerPrefs.BARD);
        if (i == null) i = new Intent(Intent.ACTION_ASSIST);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try { c.startActivity(i); call.resolve(); } catch (Exception e) { call.reject("Gemini isn’t installed"); }
    }

    @PluginMethod
    public void openOverlaySettings(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, android.net.Uri.parse("package:" + getContext().getPackageName()));
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }

    @PluginMethod
    public void setBlocker(PluginCall call) {
        Context c = getContext();
        BlockerPrefs.setConfig(c, call.getData());
        boolean on = BlockerPrefs.enabled(c) && Settings.canDrawOverlays(c) && hasAccess();
        try {
            if (on) BlockerService.start(c); else BlockerService.stop(c);
        } catch (Exception e) { call.reject("Could not start blocker: " + e.getMessage()); return; }
        JSObject r = new JSObject(); r.put("running", on); call.resolve(r);
    }

    @PluginMethod
    public void blockerStats(PluginCall call) {
        try { call.resolve(new JSObject(BlockerPrefs.statsJson(getContext()))); }
        catch (Exception e) { JSObject r = new JSObject(); r.put("days", new JSObject()); call.resolve(r); }
    }

    @PluginMethod
    public void setFocusUntil(PluginCall call) {
        Double until = call.getDouble("until", 0.0);
        BlockerPrefs.setFocusUntil(getContext(), until == null ? 0 : until.longValue());
        call.resolve();
    }

    // ---------------- focus timer (works with the screen off) ----------------
    @PluginMethod
    public void focusSchedule(PluginCall call) {
        Double endAt = call.getDouble("endAt");
        if (endAt == null) { call.reject("endAt required"); return; }
        FocusTimer.schedule(getContext(), endAt.longValue(), call.getString("phase", "focus"), call.getString("label", "Focus"),
                call.getInt("round", 1), call.getInt("breakMin", 0));
        call.resolve();
    }

    @PluginMethod
    public void focusCancel(PluginCall call) {
        FocusTimer.cancel(getContext());
        call.resolve();
    }

    // ---------------- home-screen widget ----------------
    @PluginMethod
    public void updateWidget(PluginCall call) {
        Context c = getContext();
        CalmWidgetProvider.prefs(c).edit()
                .putString("date", BlockerPrefs.today())
                .putInt("minutes", call.getInt("minutes", 0))
                .putInt("goal", call.getInt("goal", 10))
                .putInt("streak", call.getInt("streak", 0))
                .putInt("focus", call.getInt("focus", 0))
                .putInt("habitsDone", call.getInt("habitsDone", 0))
                .putInt("habitsTotal", call.getInt("habitsTotal", 0))
                .putString("next", call.getString("next", ""))
                .putInt("tasksLeft", call.getInt("tasksLeft", 0))
                .putString("nextAt", call.getString("nextAt", ""))
                .putLong("nextEnd", call.getData().optLong("nextEnd", 0))
                .putString("goalsLine", call.getString("goalsLine", ""))
                .putString("sleepLine", call.getString("sleepLine", ""))
                .putString("habitsList", call.getString("habitsList", ""))
                .apply();
        executor.execute(() -> { try { CalmWidgetProvider.refreshAll(c); } catch (Exception ignored) {} });
        call.resolve();
    }

    private static String iconB64(Drawable dr) {
        int size = 48;
        Bitmap bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bmp);
        dr.setBounds(0, 0, size, size);
        dr.draw(canvas);
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        bmp.compress(Bitmap.CompressFormat.PNG, 90, bos);
        bmp.recycle();
        return Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP);
    }
}
