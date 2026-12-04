package com.jmrotter.calmhabits;

import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ResolveInfo;

import java.util.Calendar;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Small, shared helpers over UsageStatsManager used by the blocker service and the widget. */
final class UsageMath {
    private UsageMath() {}

    static long startOfToday() {
        Calendar c = Calendar.getInstance();
        c.set(Calendar.HOUR_OF_DAY, 0); c.set(Calendar.MINUTE, 0); c.set(Calendar.SECOND, 0); c.set(Calendar.MILLISECOND, 0);
        return c.getTimeInMillis();
    }

    static Set<String> ignored(Context ctx) {
        Set<String> s = new HashSet<>();
        Intent home = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME);
        List<ResolveInfo> l = ctx.getPackageManager().queryIntentActivities(home, 0);
        for (ResolveInfo r : l) s.add(r.activityInfo.packageName);
        s.add("com.android.systemui");
        s.add("android");
        return s;
    }

    /** Foreground milliseconds per package since midnight (only for `only` if non-null). */
    static Map<String, Long> todayUsage(Context ctx, Set<String> only) {
        UsageStatsManager usm = (UsageStatsManager) ctx.getSystemService(Context.USAGE_STATS_SERVICE);
        long start = startOfToday(), now = System.currentTimeMillis();
        Set<String> ignore = ignored(ctx);
        Map<String, Long> open = new HashMap<>(), out = new HashMap<>();
        UsageEvents ev = usm.queryEvents(start, now);
        UsageEvents.Event e = new UsageEvents.Event();
        while (ev.hasNextEvent()) {
            ev.getNextEvent(e);
            String pkg = e.getPackageName();
            int t = e.getEventType();
            if (t == 1) { // resumed
                if (ignore.contains(pkg) || (only != null && !only.contains(pkg))) continue;
                if (!open.containsKey(pkg)) open.put(pkg, e.getTimeStamp());
            } else if (t == 2) { // paused
                Long s = open.remove(pkg);
                if (s != null) out.merge(pkg, e.getTimeStamp() - s, Long::sum);
            } else if (t == 16) { // screen off closes everything
                for (Map.Entry<String, Long> en : open.entrySet()) out.merge(en.getKey(), e.getTimeStamp() - en.getValue(), Long::sum);
                open.clear();
            }
        }
        for (Map.Entry<String, Long> en : open.entrySet()) out.merge(en.getKey(), now - en.getValue(), Long::sum);
        return out;
    }

    static long todayTotal(Context ctx) {
        long t = 0;
        for (long v : todayUsage(ctx, null).values()) t += v;
        return t;
    }
}
