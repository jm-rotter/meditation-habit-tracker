package com.jmrotter.calmhabits;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.provider.Settings;

/** Restarts the mindful blocker after a reboot or app update, if the user had it on. */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        if (BlockerPrefs.enabled(c) && Settings.canDrawOverlays(c)) {
            try { BlockerService.start(c); } catch (Exception ignored) {}
        }
    }
}
