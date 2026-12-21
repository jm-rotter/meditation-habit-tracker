package com.jmrotter.calmhabits;

import android.animation.ValueAnimator;
import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.animation.AccelerateDecelerateInterpolator;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Full-screen breathing pause shown before a chosen app opens. Built in code, so it appears instantly. */
public class PauseActivity extends Activity {
    static volatile boolean visible = false;
    private final Handler h = new Handler(Looper.getMainLooper());
    private String pkg, label, mode;
    private int left;
    private TextView phase, sub;
    private LinearLayout buttons;
    private ValueAnimator breath;

    private int dp(float v) { return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()); }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        Intent in = getIntent();
        pkg = in.getStringExtra("pkg"); label = in.getStringExtra("label"); mode = in.getStringExtra("mode");
        left = Math.max(1, in.getIntExtra("pauseSec", 6));
        int used = in.getIntExtra("usedMin", 0), limit = in.getIntExtra("limitMin", 0), opens = in.getIntExtra("opens", 0);
        getWindow().setStatusBarColor(Color.parseColor("#141a3a"));
        getWindow().setNavigationBarColor(Color.parseColor("#0d1030"));

        FrameLayout root = new FrameLayout(this);
        GradientDrawable bg = new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, new int[]{Color.parseColor("#232c66"), Color.parseColor("#0d1030")});
        root.setBackground(bg);

        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setGravity(Gravity.CENTER_HORIZONTAL);
        col.setPadding(dp(28), dp(56), dp(28), dp(36));
        root.addView(col, new FrameLayout.LayoutParams(-1, -1));

        String goal = in.getStringExtra("goal"), until = in.getStringExtra("until");
        int once = in.getIntExtra("once", 0);
        String head;
        if (mode.equals("window")) head = "24:00".equals(until) ? label + " is off today" : label + " opens at " + clock(until);
        else if (mode.equals("quiet")) head = "Nothing new on " + label;
        else head = mode.equals("limit") ? "Daily limit reached" : mode.equals("focus") ? "You’re in a focus session" : "Take a breath";
        TextView title = text(head, 26, true);
        col.addView(title);
        String msg;
        String why = (goal != null && !goal.isEmpty() ? "\nYour goal: " + goal : "") + (once > 0 ? "\nJust this once: " + once + "× today" : "");
        if (mode.equals("window")) msg = "Breathe instead?" + why;
        else if (mode.equals("limit")) msg = "You’ve used " + label + " for " + used + " min today (limit " + limit + " min)." + why;
        else if (mode.equals("focus")) msg = label + " is blocked until your focus round ends.";
        else if (mode.equals("quiet")) msg = "No one has written. You’d have a notification if they had." + (opens > 1 ? "\nOpened " + opens + "× today." : "");
        else msg = "You’re about to open " + label + (opens > 1 ? " (" + opens + "× today)" : "") + ".\nIs this what you want to do right now?";
        sub = text(msg, 16, false); sub.setAlpha(.8f); sub.setPadding(0, dp(12), 0, 0);
        col.addView(sub);

        // breathing circle
        FrameLayout stage = new FrameLayout(this);
        LinearLayout.LayoutParams sp = new LinearLayout.LayoutParams(-1, 0, 1f);
        col.addView(stage, sp);
        View circle = new View(this);
        GradientDrawable cd = new GradientDrawable(); cd.setShape(GradientDrawable.OVAL);
        cd.setColors(new int[]{Color.parseColor("#E6FFF6"), Color.parseColor("#7ee0c3")}); cd.setGradientType(GradientDrawable.RADIAL_GRADIENT); cd.setGradientRadius(dp(130));
        circle.setBackground(cd); circle.setAlpha(.9f);
        FrameLayout.LayoutParams cp = new FrameLayout.LayoutParams(dp(200), dp(200), Gravity.CENTER);
        stage.addView(circle, cp);
        phase = text("Breathe in", 20, true); phase.setTextColor(Color.parseColor("#17204d"));
        stage.addView(phase, new FrameLayout.LayoutParams(-2, -2, Gravity.CENTER));
        breath = ValueAnimator.ofFloat(.6f, 1f);
        breath.setDuration(4000); breath.setRepeatMode(ValueAnimator.REVERSE); breath.setRepeatCount(ValueAnimator.INFINITE);
        breath.setInterpolator(new AccelerateDecelerateInterpolator());
        breath.addUpdateListener(a -> { float v = (float) a.getAnimatedValue(); circle.setScaleX(v); circle.setScaleY(v); });
        breath.addListener(new android.animation.AnimatorListenerAdapter() {
            boolean in = true;
            @Override public void onAnimationRepeat(android.animation.Animator a) { in = !in; phase.setText(in ? "Breathe in" : "Breathe out"); }
        });
        breath.start();

        buttons = new LinearLayout(this);
        buttons.setOrientation(LinearLayout.VERTICAL);
        col.addView(buttons, new LinearLayout.LayoutParams(-1, -2));
        renderButtons();
        setContentView(root);
        // Android 16 (target 36) no longer calls onBackPressed(): back goes through OnBackInvokedCallback.
        // Older targets/devices ignore this registration and keep calling onBackPressed(), so it never fires twice.
        if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
            android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::closeByBack);
        h.postDelayed(countdown, 1000);
    }

    private final Runnable countdown = new Runnable() {
        @Override public void run() {
            left--;
            renderButtons();
            if (left > 0) h.postDelayed(this, 1000);
        }
    };

    /** "11:00" -> the phone's own time format (11:00 AM or 11:00) */
    private String clock(String hhmm) {
        try {
            String[] p = hhmm.split(":");
            java.util.Calendar c = java.util.Calendar.getInstance();
            c.set(java.util.Calendar.HOUR_OF_DAY, Integer.parseInt(p[0])); c.set(java.util.Calendar.MINUTE, Integer.parseInt(p[1]));
            return android.text.format.DateFormat.getTimeFormat(this).format(c.getTime());
        } catch (Exception e) { return hhmm == null ? "" : hhmm; }
    }

    private void renderButtons() {
        buttons.removeAllViews();
        if (mode.equals("window")) { renderWindowButtons(); return; }
        Button close = button(mode.equals("pause") || mode.equals("quiet") ? "I don’t need " + label : "Close " + label, true);
        close.setOnClickListener(v -> { BlockerPrefs.bump(this, pkg, "closed"); goHome(); });
        buttons.addView(close);
        if (mode.equals("focus")) return;
        int allowMin = getIntent().getIntExtra("allowMin", 10);
        String openText = left > 0 ? "Open in " + left + "s" : mode.equals("limit") ? "5 more minutes" : "Open " + label;
        Button open = button(openText, false);
        open.setEnabled(left <= 0); open.setAlpha(left <= 0 ? 1f : .45f);
        open.setOnClickListener(v -> {
            BlockerPrefs.bump(this, pkg, "opened");
            if (mode.equals("limit")) BlockerPrefs.bump(this, pkg, "once");
            BlockerPrefs.allow(this, pkg, System.currentTimeMillis() + (mode.equals("limit") ? 5 : allowMin) * 60_000L);
            finish();
        });
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2); lp.topMargin = dp(10);
        buttons.addView(open, lp);
    }

    /** a goal's time window: breathe instead (opens the app's breathing screen), or a counted 5-minute escape */
    private void renderWindowButtons() {
        Button breathe = button("Breathe instead", true);
        breathe.setOnClickListener(v -> {
            BlockerPrefs.bump(this, pkg, "closed");
            Intent i = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse("calmhabits://breathe"), this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try { startActivity(i); finish(); } catch (Exception e) { goHome(); }
        });
        buttons.addView(breathe);
        Button once = button(left > 0 ? "Just this once in " + left + "s" : "Just this once (5 min)", false);
        once.setEnabled(left <= 0); once.setAlpha(left <= 0 ? 1f : .45f);
        once.setOnClickListener(v -> {
            BlockerPrefs.bump(this, pkg, "opened");
            BlockerPrefs.bump(this, pkg, "once");
            BlockerPrefs.allow(this, pkg, System.currentTimeMillis() + 5 * 60_000L);
            finish();
        });
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2); lp.topMargin = dp(10);
        buttons.addView(once, lp);
    }

    private void goHome() {
        Intent home = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        startActivity(home);
        finish();
    }

    private TextView text(String s, int sp, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s); t.setTextColor(Color.WHITE); t.setTextSize(sp); t.setGravity(Gravity.CENTER);
        if (bold) t.setTypeface(Typeface.create(Typeface.SERIF, Typeface.NORMAL));
        return t;
    }

    private Button button(String s, boolean primary) {
        Button b = new Button(this);
        b.setText(s); b.setAllCaps(false); b.setTextSize(16);
        b.setTextColor(primary ? Color.parseColor("#0b1630") : Color.WHITE);
        GradientDrawable d = new GradientDrawable(); d.setCornerRadius(dp(28));
        if (primary) d.setColors(new int[]{Color.parseColor("#7ee0c3"), Color.parseColor("#a78bfa")});
        else { d.setColor(Color.parseColor("#22FFFFFF")); d.setStroke(dp(1), Color.parseColor("#33FFFFFF")); }
        d.setOrientation(GradientDrawable.Orientation.LEFT_RIGHT);
        b.setBackground(d); b.setPadding(dp(16), dp(14), dp(16), dp(14));
        return b;
    }

    @Override protected void onResume() { super.onResume(); visible = true; }
    @Override protected void onPause() { super.onPause(); visible = false; }
    @Override protected void onDestroy() { h.removeCallbacksAndMessages(null); if (breath != null) breath.cancel(); visible = false; super.onDestroy(); }
    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() { closeByBack(); }
    private void closeByBack() { BlockerPrefs.bump(this, pkg, "closed"); goHome(); }
}
