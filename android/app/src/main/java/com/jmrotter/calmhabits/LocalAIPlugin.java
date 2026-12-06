package com.jmrotter.calmhabits;

import android.app.ActivityManager;
import android.app.DownloadManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.StatFs;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.ai.edge.litertlm.Backend;
import com.google.ai.edge.litertlm.Content;
import com.google.ai.edge.litertlm.Contents;
import com.google.ai.edge.litertlm.Conversation;
import com.google.ai.edge.litertlm.ConversationConfig;
import com.google.ai.edge.litertlm.Engine;
import com.google.ai.edge.litertlm.EngineConfig;
import com.google.ai.edge.litertlm.Message;
import com.google.ai.edge.litertlm.MessageCallback;
import com.google.ai.edge.litertlm.SamplerConfig;

import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * On-device language model (Qwen2.5-1.5B-Instruct, Apache-2.0) run with Google's LiteRT-LM.
 * The model is downloaded once on request (about 1.6 GB, checked against its SHA-256) into
 * app-private storage. Everything runs on the phone: prompts and answers never leave the device.
 */
@CapacitorPlugin(name = "LocalAI")
public class LocalAIPlugin extends Plugin {
    // Pinned to a fixed commit so the file (and its hash) can never change under us.
    static final String MODEL_URL = "https://huggingface.co/litert-community/Qwen2.5-1.5B-Instruct/resolve/60257f9f1d00ca1f24cc5ce3b829b4139be1ca2b/Qwen2.5-1.5B-Instruct_multi-prefill-seq_q8_ekv4096.litertlm";
    static final long MODEL_SIZE = 1597922856L;
    static final String MODEL_SHA256 = "c4a9b7289365ab80fe599b844b77ad253eb3c53fb0e5d963d699146a6f01255e";
    static final String MODEL_NAME = "Qwen2.5 1.5B Instruct";
    static final String FILE = "qwen2.5-1.5b-instruct-q8.litertlm";
    static final long IDLE_UNLOAD_MS = 3 * 60_000L;

    private final ExecutorService worker = Executors.newSingleThreadExecutor(); // engine + generation
    private final ExecutorService io = Executors.newSingleThreadExecutor();     // hashing
    private final Handler main = new Handler(Looper.getMainLooper());
    private Engine engine;
    private String backendName = null;
    private volatile Conversation active;
    private Conversation chat;      // kept between turns of one chat, so its context isn't re-read each time
    private String chatKey = null;
    private volatile String state = null; // transient: "verifying" | "loading" | "error:<msg>"
    private final Runnable unload = this::unloadEngine;

    private SharedPreferences prefs() { return getContext().getSharedPreferences("local_ai", Context.MODE_PRIVATE); }
    private File dir() { File d = new File(getContext().getExternalFilesDir(null), "models"); d.mkdirs(); return d; }
    private File modelFile() { return new File(dir(), FILE); }
    private File partFile() { return new File(dir(), FILE + ".part"); }
    private boolean ready() { File f = modelFile(); return f.exists() && f.length() == MODEL_SIZE; }

    private long totalRamMb() {
        ActivityManager am = (ActivityManager) getContext().getSystemService(Context.ACTIVITY_SERVICE);
        ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
        am.getMemoryInfo(mi);
        return mi.totalMem / (1024 * 1024);
    }
    private boolean supported() { return Arrays.asList(Build.SUPPORTED_ABIS).contains("arm64-v8a") && totalRamMb() >= 5500; }

    // ------------------------------------------------------------------ status + download

    @PluginMethod
    public void status(PluginCall call) {
        JSObject r = new JSObject();
        r.put("model", MODEL_NAME);
        r.put("size", MODEL_SIZE);
        r.put("ramMb", totalRamMb());
        r.put("supported", supported());
        r.put("freeBytes", new StatFs(dir().getPath()).getAvailableBytes());
        r.put("loaded", engine != null);
        r.put("backend", backendName != null ? backendName : prefs().getString("gpu", "").equals("ok") ? "GPU" : prefs().getString("gpu", "").equals("failed") ? "CPU" : "auto");
        r.put("gpuAllowed", prefs().getBoolean("gpuAllowed", true));
        String s = "none";
        long done = 0;
        long id = prefs().getLong("downloadId", -1);
        if (ready()) s = "ready";
        else if (state != null && (state.equals("verifying") || state.startsWith("error:"))) s = state.equals("verifying") ? "verifying" : "error";
        else if (id >= 0) {
            DownloadManager dm = (DownloadManager) getContext().getSystemService(Context.DOWNLOAD_SERVICE);
            try (Cursor c = dm.query(new DownloadManager.Query().setFilterById(id))) {
                if (c != null && c.moveToFirst()) {
                    int st = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                    done = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR));
                    if (st == DownloadManager.STATUS_SUCCESSFUL) { s = "verifying"; verify(); }
                    else if (st == DownloadManager.STATUS_FAILED) {
                        int reason = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON));
                        s = "error"; state = "error:Download failed (" + reason + "). Check your connection and storage, then try again.";
                        prefs().edit().remove("downloadId").apply();
                    } else {
                        s = st == DownloadManager.STATUS_PAUSED ? "paused" : "downloading";
                        if (st == DownloadManager.STATUS_PAUSED) {
                            int reason = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON));
                            r.put("pausedReason", reason == DownloadManager.PAUSED_QUEUED_FOR_WIFI ? "wifi" : reason == DownloadManager.PAUSED_WAITING_FOR_NETWORK ? "network" : "other");
                        }
                    }
                } else prefs().edit().remove("downloadId").apply();
            }
        }
        r.put("state", s);
        r.put("downloaded", done);
        if (state != null && state.startsWith("error:")) r.put("error", state.substring(6));
        call.resolve(r);
    }

    @PluginMethod
    public void download(PluginCall call) {
        if (ready()) { call.resolve(); return; }
        if (!supported()) { call.reject("This phone doesn't have enough memory for the on-device model."); return; }
        long free = new StatFs(dir().getPath()).getAvailableBytes();
        if (free < MODEL_SIZE + 300L * 1024 * 1024) { call.reject("Not enough free storage. The model needs about 1.9 GB."); return; }
        state = null;
        partFile().delete();
        DownloadManager dm = (DownloadManager) getContext().getSystemService(Context.DOWNLOAD_SERVICE);
        long old = prefs().getLong("downloadId", -1);
        if (old >= 0) dm.remove(old);
        boolean wifiOnly = Boolean.TRUE.equals(call.getBoolean("wifiOnly", true));
        DownloadManager.Request req = new DownloadManager.Request(Uri.parse(MODEL_URL))
                .setTitle("Calm Habits AI coach")
                .setDescription("On-device model · " + MODEL_NAME)
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE)
                .setAllowedOverMetered(!wifiOnly)
                .setAllowedOverRoaming(false)
                .setDestinationInExternalFilesDir(getContext(), "models", FILE + ".part");
        long id = dm.enqueue(req);
        prefs().edit().putLong("downloadId", id).apply();
        call.resolve();
    }

    @PluginMethod
    public void cancelDownload(PluginCall call) {
        long id = prefs().getLong("downloadId", -1);
        if (id >= 0) ((DownloadManager) getContext().getSystemService(Context.DOWNLOAD_SERVICE)).remove(id);
        prefs().edit().remove("downloadId").apply();
        partFile().delete();
        state = null;
        call.resolve();
    }

    @PluginMethod
    public void deleteModel(PluginCall call) {
        worker.execute(() -> {
            unloadEngine();
            modelFile().delete();
            partFile().delete();
            prefs().edit().remove("downloadId").apply();
            state = null;
            call.resolve();
        });
    }

    /** check the finished download against the pinned SHA-256, then move it into place */
    private synchronized void verify() {
        if ("verifying".equals(state)) return;
        state = "verifying";
        io.execute(() -> {
            File part = partFile();
            try {
                if (part.length() != MODEL_SIZE) throw new Exception("The download is incomplete. Please try again.");
                MessageDigest md = MessageDigest.getInstance("SHA-256");
                byte[] buf = new byte[1 << 20];
                try (InputStream in = new FileInputStream(part)) { int n; while ((n = in.read(buf)) > 0) md.update(buf, 0, n); }
                StringBuilder hex = new StringBuilder();
                for (byte b : md.digest()) hex.append(String.format("%02x", b));
                if (!hex.toString().equals(MODEL_SHA256)) throw new Exception("The downloaded file didn't pass its integrity check. Please try again.");
                if (!part.renameTo(modelFile())) throw new Exception("Couldn't save the model.");
                prefs().edit().remove("downloadId").apply();
                state = null;
                notifyListeners("aiStatus", new JSObject().put("state", "ready"));
            } catch (Exception e) {
                part.delete();
                prefs().edit().remove("downloadId").apply();
                state = "error:" + e.getMessage();
            }
        });
    }

    // ------------------------------------------------------------------ generation

    private void ensureEngine() throws Exception {
        main.removeCallbacks(unload);
        if (engine != null) return;
        if (!ready()) throw new Exception("The AI model isn't downloaded yet.");
        notifyListeners("aiStatus", new JSObject().put("state", "loading"));
        String cache = new File(getContext().getCacheDir(), "litertlm").getPath();
        new File(cache).mkdirs();
        SharedPreferences p = prefs();
        // GPU makes reading the prompt many times faster. If a previous GPU attempt never finished
        // (the driver crashed the app), or it failed, stay on the CPU from then on.
        if ("trying".equals(p.getString("gpu", ""))) p.edit().putString("gpu", "failed").commit();
        Engine e = null;
        if (p.getBoolean("gpuAllowed", true) && !"failed".equals(p.getString("gpu", ""))) {
            p.edit().putString("gpu", "trying").commit();
            try {
                e = new Engine(new EngineConfig(modelFile().getPath(), new Backend.GPU(), null, null, null, null, cache));
                e.initialize();
                p.edit().putString("gpu", "ok").commit();
                backendName = "GPU";
            } catch (Throwable t) {
                try { if (e != null) e.close(); } catch (Throwable ignored) {}
                e = null;
                p.edit().putString("gpu", "failed").commit();
            }
        }
        if (e == null) {
            e = new Engine(new EngineConfig(modelFile().getPath(), new Backend.CPU(), null, null, null, null, cache));
            e.initialize();
            backendName = "CPU";
        }
        engine = e;
        notifyListeners("aiStatus", new JSObject().put("state", "loaded"));
    }

    private void unloadEngine() {
        worker.execute(() -> {
            if (active != null) return; // busy; it will schedule another unload when done
            closeChat();
            if (engine != null) { try { engine.close(); } catch (Throwable ignored) {} engine = null; backendName = null; }
        });
    }

    /** a generation failed on the GPU: use the CPU from now on (the user can re-enable it in Settings) */
    private void gpuFailed() {
        if (!"GPU".equals(backendName)) return;
        prefs().edit().putString("gpu", "failed").apply();
        closeChat();
        if (engine != null) { try { engine.close(); } catch (Throwable ignored) {} engine = null; backendName = null; }
    }

    private void closeChat() {
        if (chat != null) { try { chat.close(); } catch (Throwable ignored) {} }
        chat = null; chatKey = null;
    }

    @PluginMethod
    public void setGpuAllowed(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", true));
        SharedPreferences.Editor ed = prefs().edit().putBoolean("gpuAllowed", on);
        if (on) ed.remove("gpu"); // give the GPU another try
        ed.apply();
        unloadEngine();
        call.resolve();
    }

    private static String textOf(Message m) {
        StringBuilder sb = new StringBuilder();
        if (m == null || m.getContents() == null) return "";
        for (Content c : m.getContents().getContents()) if (c instanceof Content.Text) sb.append(((Content.Text) c).getText());
        return sb.toString();
    }

    /**
     * generate({ id, system, history: [{ role: 'user'|'model', text }], prompt, temperature, maxChars, session })
     * Streams { id, delta } on "aiToken" and resolves with { text } when done.
     * With a session key the conversation is kept, and later calls with the same key just add a turn
     * (system and history are only read when the session starts).
     */
    @PluginMethod
    public void generate(PluginCall call) {
        String id = call.getString("id", "");
        String system = call.getString("system", "");
        String prompt = call.getString("prompt", "");
        double temp = call.getDouble("temperature", 0.7);
        int maxChars = call.getInt("maxChars", 4000);
        JSArray hist = call.getArray("history", new JSArray());
        String session = call.getString("session", null);
        worker.execute(() -> {
            try {
                ensureEngine();
                Conversation conv;
                if (session != null && session.equals(chatKey) && chat != null) conv = chat;
                else {
                    List<Message> initial = new ArrayList<>();
                    for (int i = 0; i < hist.length(); i++) {
                        JSONObject h = hist.getJSONObject(i);
                        String t = h.optString("text");
                        initial.add("model".equals(h.optString("role")) ? Message.Companion.model(t) : Message.Companion.user(t));
                    }
                    ConversationConfig cc = new ConversationConfig(Contents.Companion.of(system), initial, new ArrayList<>(), new SamplerConfig(40, 0.95, temp, 0));
                    conv = engine.createConversation(cc);
                    if (session != null) { closeChat(); chat = conv; chatKey = session; }
                }
                active = conv;
                final StringBuilder acc = new StringBuilder();
                final Object lock = new Object();
                final boolean[] finished = {false};
                final Throwable[] failure = {null};
                conv.sendMessageAsync(prompt, new MessageCallback() {
                    @Override public void onMessage(Message m) {
                        String t = textOf(m);
                        if (t.isEmpty()) return;
                        String delta;
                        // tolerate both streaming styles: deltas, or the full text so far
                        if (acc.length() > 0 && t.length() > acc.length() && t.startsWith(acc.toString())) delta = t.substring(acc.length());
                        else delta = t;
                        acc.append(delta);
                        notifyListeners("aiToken", new JSObject().put("id", id).put("delta", delta));
                        if (acc.length() > maxChars) { try { conv.cancelProcess(); } catch (Throwable ignored) {} }
                    }
                    @Override public void onDone() { synchronized (lock) { finished[0] = true; lock.notifyAll(); } }
                    @Override public void onError(Throwable t) { synchronized (lock) { failure[0] = t; finished[0] = true; lock.notifyAll(); } }
                });
                synchronized (lock) { while (!finished[0]) lock.wait(); }
                if (conv != chat) { try { conv.close(); } catch (Throwable ignored) {} }
                else if (failure[0] != null) closeChat(); // don't keep a conversation in an unknown state
                active = null;
                main.postDelayed(unload, IDLE_UNLOAD_MS);
                if (failure[0] != null && acc.length() == 0) { gpuFailed(); call.reject(String.valueOf(failure[0].getMessage())); return; }
                call.resolve(new JSObject().put("text", acc.toString()));
            } catch (Throwable e) {
                active = null;
                closeChat();
                gpuFailed();
                main.postDelayed(unload, IDLE_UNLOAD_MS);
                call.reject(e.getMessage() == null ? e.toString() : e.getMessage());
            }
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        Conversation c = active;
        if (c != null) { try { c.cancelProcess(); } catch (Throwable ignored) {} }
        call.resolve();
    }

    /** load the model in the background ahead of time, so the first answer comes faster */
    @PluginMethod
    public void warmUp(PluginCall call) {
        worker.execute(() -> {
            try { ensureEngine(); main.postDelayed(unload, IDLE_UNLOAD_MS); call.resolve(); }
            catch (Throwable e) { call.reject(String.valueOf(e.getMessage())); }
        });
    }

    @Override
    protected void handleOnDestroy() {
        main.removeCallbacks(unload);
        worker.execute(() -> { closeChat(); if (engine != null) { try { engine.close(); } catch (Throwable ignored) {} engine = null; } });
    }
}
