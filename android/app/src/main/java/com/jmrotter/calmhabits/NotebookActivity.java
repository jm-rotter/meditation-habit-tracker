package com.jmrotter.calmhabits;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.Editable;
import android.text.InputType;
import android.text.TextWatcher;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

/**
 * Question notebook, shown instead of Gemini: write the question down for tonight, or ask now after a short wait.
 * Saved questions wait in BlockerPrefs until the app takes them (Today shows them in the evening).
 */
public class NotebookActivity extends Activity {
    static volatile boolean visible = false;
    private final Handler h = new Handler(Looper.getMainLooper());
    private int left;
    private EditText input;
    private Button save, ask;
    private boolean done = false;

    private int dp(float v) { return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()); }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        Intent in = getIntent();
        left = Math.max(1, in.getIntExtra("waitSec", 10));
        int saved = in.getIntExtra("saved", 0);
        getWindow().setStatusBarColor(Color.parseColor("#141a3a"));
        getWindow().setNavigationBarColor(Color.parseColor("#0d1030"));
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE | WindowManager.LayoutParams.SOFT_INPUT_STATE_VISIBLE);

        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(dp(28), dp(56), dp(28), dp(28));
        col.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, new int[]{Color.parseColor("#232c66"), Color.parseColor("#0d1030")}));

        col.addView(text("What did you want to ask?", 26, true));
        TextView sub = text("Write it down. Tonight you decide if it’s still worth asking."
                + (saved > 0 ? "\n" + saved + (saved == 1 ? " question" : " questions") + " saved today" : ""), 16, false);
        sub.setAlpha(.8f); sub.setPadding(0, dp(12), 0, dp(20));
        col.addView(sub);

        input = new EditText(this);
        input.setHint("Your question…");
        input.setHintTextColor(Color.parseColor("#88FFFFFF"));
        input.setTextColor(Color.WHITE); input.setTextSize(18);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        input.setImeOptions(EditorInfo.IME_FLAG_NO_EXTRACT_UI);
        input.setMinLines(3); input.setGravity(Gravity.TOP | Gravity.START);
        GradientDrawable box = new GradientDrawable(); box.setCornerRadius(dp(18));
        box.setColor(Color.parseColor("#22FFFFFF")); box.setStroke(dp(1), Color.parseColor("#33FFFFFF"));
        input.setBackground(box); input.setPadding(dp(16), dp(14), dp(16), dp(14));
        input.setContentDescription("Your question");
        col.addView(input, new LinearLayout.LayoutParams(-1, -2));
        col.addView(new android.view.View(this), new LinearLayout.LayoutParams(-1, 0, 1f));

        save = button("Save for tonight", true);
        save.setOnClickListener(v -> save());
        col.addView(save, new LinearLayout.LayoutParams(-1, -2));
        ask = button("", false);
        ask.setOnClickListener(v -> askNow());
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2); lp.topMargin = dp(10);
        col.addView(ask, lp);
        input.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int a, int c, int d) {}
            @Override public void onTextChanged(CharSequence s, int a, int c, int d) {}
            @Override public void afterTextChanged(Editable s) { render(); }
        });
        render();
        setContentView(col);
        // edge-to-edge (Android 15+): adjustResize no longer moves the buttons, so pad above the keyboard and bars ourselves
        if (Build.VERSION.SDK_INT >= 30) col.setOnApplyWindowInsetsListener((v, ins) -> {
            android.graphics.Insets i = ins.getInsets(android.view.WindowInsets.Type.ime() | android.view.WindowInsets.Type.systemBars());
            v.setPadding(dp(28), Math.max(dp(56), i.top + dp(24)), dp(28), i.bottom + dp(16));
            return android.view.WindowInsets.CONSUMED;
        });
        if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
            android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::leave);
        input.requestFocus();
        h.postDelayed(() -> { InputMethodManager im = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE); if (im != null) im.showSoftInput(input, 0); }, 200);
        h.postDelayed(countdown, 1000);
    }

    private final Runnable countdown = new Runnable() {
        @Override public void run() { left--; render(); if (left > 0) h.postDelayed(this, 1000); }
    };

    private String q() { return input.getText().toString().trim(); }

    private void render() {
        boolean has = !q().isEmpty();
        save.setEnabled(has); save.setAlpha(has ? 1f : .45f);
        ask.setText(left > 0 ? "Ask Gemini now in " + left + "s" : "Ask Gemini now");
        ask.setEnabled(left <= 0); ask.setAlpha(left <= 0 ? 1f : .45f);
    }

    private void save() {
        String s = q();
        if (s.isEmpty() || done) return;
        done = true;
        BlockerPrefs.addQuestion(this, s, "open");
        BlockerPrefs.bump(this, BlockerPrefs.NOTEBOOK, "saved");
        BlockerPrefs.bump(this, BlockerPrefs.NOTEBOOK, "closed");
        Toast.makeText(this, "Saved. It’s on Today this evening.", Toast.LENGTH_SHORT).show();
        goHome();
    }

    /** let Gemini through for the blocker's "leave me alone" minutes; a typed question is kept as asked and copied */
    private void askNow() {
        if (done) return;
        done = true;
        String s = q();
        if (!s.isEmpty()) {
            BlockerPrefs.addQuestion(this, s, "asked");
            ClipboardManager cm = (ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
            if (cm != null) cm.setPrimaryClip(ClipData.newPlainText("Question", s));
        }
        BlockerPrefs.bump(this, BlockerPrefs.NOTEBOOK, "opened");
        BlockerPrefs.allow(this, BlockerPrefs.NOTEBOOK, System.currentTimeMillis() + getIntent().getIntExtra("allowMin", 10) * 60_000L);
        finish();
    }

    /** back, home or switching away: a typed question is never lost */
    private void leave() {
        if (done) return;
        if (!q().isEmpty()) { save(); return; }
        done = true;
        BlockerPrefs.bump(this, BlockerPrefs.NOTEBOOK, "closed");
        goHome();
    }

    private void goHome() {
        startActivity(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        finish();
    }

    private TextView text(String s, int sp, boolean serif) {
        TextView t = new TextView(this);
        t.setText(s); t.setTextColor(Color.WHITE); t.setTextSize(sp);
        if (serif) t.setTypeface(Typeface.create(Typeface.SERIF, Typeface.NORMAL));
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
    /** home or switching away: keep a typed question, and never linger (singleInstance would reuse a stale screen) */
    @Override protected void onStop() {
        super.onStop();
        if (done) return;
        done = true;
        if (!q().isEmpty()) { BlockerPrefs.addQuestion(this, q(), "open"); BlockerPrefs.bump(this, BlockerPrefs.NOTEBOOK, "saved"); }
        finish();
    }
    @Override protected void onDestroy() { h.removeCallbacksAndMessages(null); visible = false; super.onDestroy(); }
    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() { leave(); }
}
