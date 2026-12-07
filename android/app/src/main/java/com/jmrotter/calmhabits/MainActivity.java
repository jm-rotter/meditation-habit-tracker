package com.jmrotter.calmhabits;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(PhoneUsagePlugin.class);
        registerPlugin(LocalAIPlugin.class);
        registerPlugin(AppInfoPlugin.class);
        registerPlugin(CalendarPlugin.class);
        registerPlugin(StepsPlugin.class);
        setIntent(dropReplay(shareToLink(getIntent())));
        super.onCreate(savedInstanceState);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(shareToLink(intent));
    }

    /** reopening from Recents after the process died replays the old launch intent: drop its link so a widget tick
     *  (calmhabits://habit?id=) or any other deep link doesn't run again */
    private static Intent dropReplay(Intent in) {
        if (in == null || (in.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) == 0) return in;
        return new Intent(in).setData(null);
    }

    /** text shared from another app becomes a calmhabits://add?text=… link, which the web app turns into a task */
    private static Intent shareToLink(Intent in) {
        if (in == null || !Intent.ACTION_SEND.equals(in.getAction())) return in;
        String text = in.getStringExtra(Intent.EXTRA_TEXT);
        String subject = in.getStringExtra(Intent.EXTRA_SUBJECT);
        if (text == null) text = "";
        if (subject != null && !subject.isEmpty() && !text.contains(subject)) text = subject + " " + text;
        Intent out = new Intent(Intent.ACTION_VIEW, Uri.parse("calmhabits://add?text=" + Uri.encode(text.trim())));
        return out;
    }
}
