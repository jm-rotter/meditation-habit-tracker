package com.jmrotter.calmhabits;

import android.app.Notification;
import android.content.Context;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import androidx.core.app.NotificationManagerCompat;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * "Only when something's new" for the blocker: is there a notification waiting from this app, or did the user
 * just tap one? Reads only the package, flags and category of notifications, never their text, and stores nothing.
 */
public class NotifWatch extends NotificationListenerService {
    private static volatile NotifWatch live = null;
    private static final Map<String, Long> tapped = new ConcurrentHashMap<>();
    private static final long TAP_MS = 15_000; // tapping a notification removes it as the app opens: still counts as new

    static boolean granted(Context c) { return NotificationManagerCompat.getEnabledListenerPackages(c).contains(c.getPackageName()); }
    static boolean connected() { return live != null; }

    @Override public void onListenerConnected() { live = this; }
    @Override public void onListenerDisconnected() { live = null; }

    @Override
    public void onNotificationRemoved(StatusBarNotification sbn, RankingMap rm, int reason) {
        if (reason == REASON_CLICK) tapped.put(sbn.getPackageName(), System.currentTimeMillis());
    }

    /** a waiting message or call from pkg (a foreground-service notification alone doesn't count, a call does) */
    static boolean fresh(String pkg) {
        Long t = tapped.get(pkg);
        if (t != null && System.currentTimeMillis() - t < TAP_MS) return true;
        NotifWatch l = live;
        if (l == null) return false;
        try {
            StatusBarNotification[] all = l.getActiveNotifications();
            if (all == null) return false;
            for (StatusBarNotification s : all) {
                if (!pkg.equals(s.getPackageName())) continue;
                Notification n = s.getNotification();
                if ((n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) continue;
                if (Notification.CATEGORY_CALL.equals(n.category) || (n.flags & Notification.FLAG_FOREGROUND_SERVICE) == 0) return true;
            }
        } catch (Exception ignored) {}
        return false;
    }
}
