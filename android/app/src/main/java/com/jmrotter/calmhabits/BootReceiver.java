package com.jmrotter.calmhabits;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.provider.Settings;

/**
 * After a reboot or app update: restarts the mindful blocker if the user had it on, and takes a step counter
 * reading (the counter restarts from 0 at boot). Also receives StepsPlugin's nightly alarm (ACTION_TICK).
 * Both re-arm that alarm.
 */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        if (!StepsPlugin.ACTION_TICK.equals(i.getAction()) && BlockerPrefs.enabled(c) && Settings.canDrawOverlays(c)) {
            try { BlockerService.start(c); } catch (Exception ignored) {}
        }
        StepsPlugin.schedule(c);
        PendingResult pending = goAsync();
        StepsPlugin.read(c, pending::finish);
    }
}
