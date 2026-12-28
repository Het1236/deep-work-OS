package in.lifeos.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.KeyguardManager;
import android.content.ActivityNotFoundException;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.hardware.biometrics.BiometricPrompt;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.PowerManager;
import android.os.SystemClock;
import android.provider.MediaStore;
import android.provider.Settings;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.CookieManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.io.File;
import java.text.NumberFormat;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONException;
import org.json.JSONObject;

/** One window showing the phone screens of the website, plus the things a website is not allowed to do. */
public final class MainActivity extends ComponentActivity {
    private static final Uri SITE = Uri.parse(BuildConfig.SITE);
    private static final int GROUND = Color.rgb(11, 17, 16);
    private static final long LOCK_AFTER = 60_000;

    private final ExecutorService background = Executors.newSingleThreadExecutor();
    private Store store;
    private FrameLayout root;
    private LinearLayout cover;
    private TextView coverText;
    private Button coverButton;
    private WebView web;
    private JavaScriptReplyProxy page;
    private SpeechRecognizer ears;
    private ValueCallback<Uri[]> chooser;
    private Uri photo;
    private String waitingView, waitingText;
    private boolean unlocked, unlocking, failed, healthBefore;
    private long leftAt;

    private final ActivityResultLauncher<String[]> askPermission = registerForActivityResult(new ActivityResultContracts.RequestMultiplePermissions(), r -> {
        if (r.containsKey(Manifest.permission.RECORD_AUDIO)) {
            if (Boolean.TRUE.equals(r.get(Manifest.permission.RECORD_AUDIO))) listen(); else heard("", true, "Allow the microphone to speak to Life OS");
            return;
        }
        if (Build.VERSION.SDK_INT >= 34 && r.containsKey(Health.NEEDED[0])) {
            // Refused before, so Android no longer shows the question. Its own settings page still can.
            if (healthBefore ? !Health.inBackground(this) : !Health.allowed(this) && !shouldShowRequestPermissionRationale(Health.NEEDED[0])) healthSettings();
            HealthWorker.now(this);
            status();
            return;
        }
        for (String p : r.keySet()) if (!Boolean.TRUE.equals(r.get(p)) && !shouldShowRequestPermissionRationale(p)) { appSettings(); break; }
        if (ScanWorker.canRead(this)) ScanWorker.now(this, 0, 0);
        status();
    });
    private final ActivityResultLauncher<Intent> pickPhoto = registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), r -> {
        Uri got = r.getResultCode() != RESULT_OK ? null : r.getData() != null && r.getData().getData() != null ? r.getData().getData() : photo;
        if (chooser != null) chooser.onReceiveValue(got == null ? null : new Uri[]{got});
        chooser = null;
    });
    private final BroadcastReceiver scanned = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) {
            tell("scanned", json("found", i.getIntExtra("found", 0), "error", i.getStringExtra("error")));
            status();
        }
    };

    private final BroadcastReceiver healthDone = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) { tell("health", json("error", i.getStringExtra("error"))); status(); }
    };

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        store = new Store(this);
        root = new FrameLayout(this);
        root.setBackgroundColor(GROUND);
        root.setOnApplyWindowInsetsListener((v, in) -> {
            Insets i;
            if (Build.VERSION.SDK_INT >= 30) i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
            else i = in.getSystemWindowInsets();
            v.setPadding(i.left, i.top, i.right, i.bottom);
            return Build.VERSION.SDK_INT >= 30 ? WindowInsets.CONSUMED : in.consumeSystemWindowInsets();
        });
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
        makeCover();
        setContentView(root);
        makeWeb();
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() { if (!failed && web.canGoBack()) web.goBack(); else moveTaskToBack(true); }
        });
        ContextCompat.registerReceiver(this, scanned, new IntentFilter(ScanWorker.DONE), ContextCompat.RECEIVER_NOT_EXPORTED);
        ContextCompat.registerReceiver(this, healthDone, new IntentFilter(HealthWorker.DONE), ContextCompat.RECEIVER_NOT_EXPORTED);
        take(getIntent(), true);
        if (store.token() != null) ScanWorker.everySixHours(this);
    }

    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); take(i, false); }

    @Override protected void onStart() {
        super.onStart();
        boolean lock = store.p.getBoolean("lock", false) && canLock();
        if (!lock) unlocked = true;
        else if (leftAt > 0 && SystemClock.elapsedRealtime() - leftAt > LOCK_AFTER) unlocked = false;
        if (Build.VERSION.SDK_INT >= 33) setRecentsScreenshotEnabled(!lock);
        showCover();
        if (!unlocked) unlock();
        if (store.token() != null) { ScanWorker.now(this, 0, 0); HealthWorker.now(this); }
    }

    @Override protected void onResume() { super.onResume(); web.onResume(); status(); }

    @Override protected void onPause() { CookieManager.getInstance().flush(); super.onPause(); }

    @Override protected void onStop() { leftAt = SystemClock.elapsedRealtime(); stopEars(); web.onPause(); super.onStop(); }

    @Override protected void onDestroy() {
        unregisterReceiver(scanned);
        unregisterReceiver(healthDone);
        background.shutdown();
        stopEars();
        web.destroy();
        super.onDestroy();
    }

    // ---- the page ----

    @SuppressLint("SetJavaScriptEnabled")
    private void makeWeb() {
        web = new WebView(this);
        web.setBackgroundColor(GROUND);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setMediaPlaybackRequiresUserGesture(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (ours(u)) return false;
                if (!r.isForMainFrame()) return true;
                // The sign-in page could not finish here, so start again instead of going round in circles.
                if ("lifeos".equals(u.getScheme())) v.loadUrl(BuildConfig.SITE + "/login?error=auth"); else outside(u);
                return true;
            }
            @Override public void onPageStarted(WebView v, String url, android.graphics.Bitmap icon) { failed = false; page = null; ground(GROUND, false); }
            @Override public void onPageFinished(WebView v, String url) { showCover(); }
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) { if (r.isForMainFrame()) { failed = true; showCover(); } }
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { root.removeView(web); web.destroy(); makeWeb(); web.loadUrl(BuildConfig.SITE + "/m"); return true; }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) { choose(cb, p); return true; }
        });
        // Only our own site can talk to the phone, and only from the page itself, never a frame inside it.
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER))
            WebViewCompat.addWebMessageListener(web, "LifeOSNative", Collections.singleton(BuildConfig.SITE), (v, m, from, mainFrame, reply) -> {
                if (!mainFrame || m.getData() == null) return;
                page = reply;
                try { from(new JSONObject(m.getData())); } catch (JSONException e) { /* not a message of ours */ }
            });
        root.addView(web, 0, new FrameLayout.LayoutParams(-1, -1));
    }

    private static boolean ours(Uri u) { return "https".equals(u.getScheme()) && Objects.equals(u.getAuthority(), SITE.getAuthority()); }

    private void outside(Uri u) {
        if (!"https".equals(u.getScheme()) && !"http".equals(u.getScheme()) && !"mailto".equals(u.getScheme())) return;
        try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException e) { /* no browser */ }
    }

    /** Opened from the launcher, a notification, the widget, the tile, a share, or the browser after sign-in. */
    private void take(Intent i, boolean first) {
        Uri u = i.getData();
        if (Intent.ACTION_VIEW.equals(i.getAction()) && u != null && "lifeos".equals(u.getScheme()) && u.getQueryParameter("code") != null) {
            web.loadUrl(SITE.buildUpon().path("/auth/callback").appendQueryParameter("code", u.getQueryParameter("code")).build().toString());
            return;
        }
        if (Intent.ACTION_SEND.equals(i.getAction())) waitingText = i.getStringExtra(Intent.EXTRA_TEXT);
        String view = i.getStringExtra("view");
        // Coming back from the list of recent apps is not a new press on the icon.
        if (view == null && i.getComponent() != null && i.getComponent().getClassName().endsWith(".AddPayment")
            && (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) == 0) view = "quick";
        if (view != null && view.matches("[a-z]{1,12}(:[a-z]{1,8})?")) waitingView = view;
        i.removeExtra("view");
        if (first || web.getUrl() == null) start();
        else if (page != null) handOver();
        else if (waitingView != null || waitingText != null) start();
    }

    /** Opens straight on the screen that was asked for, instead of opening Today first and then moving. */
    private void start() {
        String[] v = waitingView == null || waitingText != null ? new String[0] : waitingView.split(":");
        if (v.length > 0) waitingView = null;
        web.loadUrl(BuildConfig.SITE + "/m" + (v.length > 0 ? "?v=" + v[0] : "") + (v.length > 1 ? "&c=" + v[1] : ""));
    }

    private void handOver() {
        if (waitingText != null) tell("shared", json("text", waitingText.length() > 1000 ? waitingText.substring(0, 1000) : waitingText));
        else if (waitingView != null) tell("open", json("view", waitingView));
        waitingText = waitingView = null;
    }

    private void from(JSONObject m) {
        switch (m.optString("type")) {
            case "ready": status(); handOver(); break;
            case "google": Uri u = Uri.parse(m.optString("url")); if ("https".equals(u.getScheme())) outside(u); break;
            case "pair": pair(m.optString("code")); break;
            case "scan": ScanWorker.now(this, m.optLong("since", 0), 0); break;
            case "askSms": askPermission.launch(new String[]{Manifest.permission.RECEIVE_SMS, Manifest.permission.READ_SMS}); break;
            case "askNotifications": if (Build.VERSION.SDK_INT >= 33) askPermission.launch(new String[]{Manifest.permission.POST_NOTIFICATIONS}); else appSettings(); break;
            case "askBattery": battery(); break;
            case "askHealth": askHealth(); break;
            case "healthNow": HealthWorker.now(this); break;
            case "alerts": {
                String at = m.optString("at");
                store.p.edit().putBoolean("alertMorning", m.optBoolean("morning")).putBoolean("alertMoney", m.optBoolean("money")).putBoolean("alertCash", m.optBoolean("cash"))
                    .putString("morningAt", at.matches("([01]\\d|2[0-3]):[0-5]\\d") ? at : "07:30").apply();
                Brief.schedule(this);
                status();
                break;
            }
            case "briefNow": Brief.check(this, true); break;
            case "cashDone": store.p.edit().putString("cashDone", LocalDate.now().toString()).apply(); Notices.manager(this).cancel("cash", 1); break;
            case "askDnd": startActivity(new Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS)); break;
            case "lock": store.p.edit().putBoolean("lock", m.optBoolean("on")).apply(); status(); break;
            case "listen": listen(); break;
            case "stopListening": if (ears != null) ears.stopListening(); break;
            case "focus": if (m.optBoolean("on")) Quiet.start(this, m.optInt("minutes", 50)); else Quiet.end(this); break;
            case "ground": try { ground(Color.parseColor(m.optString("color")), m.optBoolean("light")); } catch (IllegalArgumentException e) { /* keep the old one */ } break;
            case "today": today(m); break;
            default:
        }
    }

    private void today(JSONObject m) {
        boolean known = !m.isNull("left");
        long left = Math.round(m.optDouble("left", 0));
        String money = NumberFormat.getInstance(new Locale("en", "IN")).format(Math.abs(left));
        store.p.edit().putString("widgetDay", LocalDate.now().toString()).putString("widgetNext", m.optString("next"))
            .putString("widgetLeft", !known ? "Life OS" : left >= 0 ? "₹" + money + " left today" : "₹" + money + " over today").apply();
        Widget.draw(this);
        Notices.reminders(this, m.optJSONArray("reminders"));
    }

    private static JSONObject json(Object... kv) {
        JSONObject o = new JSONObject();
        try { for (int i = 0; i < kv.length; i += 2) if (kv[i + 1] != null) o.put((String) kv[i], kv[i + 1]); } catch (JSONException e) { throw new IllegalStateException(e); }
        return o;
    }

    @SuppressLint("RequiresFeature")   // page is only ever set by the listener, which needs the same feature
    private void tell(String type, JSONObject o) {
        if (page == null) return;
        try { page.postMessage(o.put("type", type).toString()); } catch (JSONException e) { throw new IllegalStateException(e); }
    }

    private void status() {
        if (page == null || isDestroyed()) return;
        background.execute(() -> {
            List<ScanWorker.Sms> waiting = store.token() == null ? new ArrayList<>() : ScanWorker.waiting(this, store);
            JSONObject o = json("paired", store.token() != null, "sms", ScanWorker.canRead(this) && has(Manifest.permission.RECEIVE_SMS),
                "notifications", Notices.manager(this).areNotificationsEnabled(),
                "battery", getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(getPackageName()), "dnd", Quiet.allowed(this),
                "waiting", waiting.size(), "lastSmsAt", store.p.getLong("lastSmsAt", 0), "lastSentAt", store.p.getLong("lastSentAt", 0), "sentToday", store.sentToday(),
                "lock", store.p.getBoolean("lock", false), "lockAvailable", canLock(), "version", BuildConfig.VERSION_NAME,
                "health", Build.VERSION.SDK_INT < 34 ? "none" : Health.allowed(this) ? "on" : "off", "healthAlways", Build.VERSION.SDK_INT >= 34 && Health.inBackground(this),
                "healthAt", store.p.getLong("healthAt", 0), "healthNights", store.p.getBoolean("healthNights", false), "healthError", store.p.getString("healthError", null),
                "alerts", json("morning", store.p.getBoolean("alertMorning", true), "at", Brief.at(store).toString(), "money", store.p.getBoolean("alertMoney", true), "cash", store.p.getBoolean("alertCash", true)), "error", store.p.getString("error", null));
            runOnUiThread(() -> tell("status", o));
        });
    }

    private boolean has(String p) { return checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED; }

    /** The signed-in page hands over a one-time code; the phone swaps it for its own token. */
    private void pair(String code) {
        background.execute(() -> {
            try {
                store.paired(Api.post("/api/phone/pair", null, json("code", code)).getString("token"));
                ScanWorker.everySixHours(this);
                ScanWorker.now(this, 0, 0);
                HealthWorker.now(this);
            } catch (Exception e) { store.error("This phone could not connect. Close Life OS and open it again."); }
            runOnUiThread(this::status);
        });
    }

    // ---- phone settings ----

    private void appSettings() { startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null))); }

    private void askHealth() {
        if (Build.VERSION.SDK_INT < 34) return;
        String[] all = java.util.Arrays.copyOf(Health.NEEDED, Health.NEEDED.length + 1);
        all[all.length - 1] = Health.BACKGROUND;
        healthBefore = Health.allowed(this);
        askPermission.launch(all);
    }

    private void healthSettings() {
        if (Build.VERSION.SDK_INT < 34) return;
        for (String page : new String[]{"MANAGE_HEALTH_PERMISSIONS", "HEALTH_HOME_SETTINGS"}) {
            try { startActivity(new Intent("android.health.connect.action." + page).putExtra(Intent.EXTRA_PACKAGE_NAME, getPackageName())); return; }
            catch (ActivityNotFoundException | SecurityException e) { /* try the next page */ }
        }
        appSettings();
    }

    @SuppressLint("BatteryLife")   // a personal app, not on the Play Store, whose job is background work
    private void battery() {
        try { startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.fromParts("package", getPackageName(), null))); }
        catch (ActivityNotFoundException e) { appSettings(); }
    }

    private void ground(int colour, boolean light) {
        root.setBackgroundColor(colour);
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            int bars = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            if (c != null) c.setSystemBarsAppearance(light ? bars : 0, bars);
        }
    }

    // ---- photos ----

    private void choose(ValueCallback<Uri[]> cb, WebChromeClient.FileChooserParams p) {
        if (chooser != null) chooser.onReceiveValue(null);
        chooser = cb;
        photo = null;
        try {
            if (p.isCaptureEnabled()) {
                File dir = new File(getCacheDir(), "photos");
                dir.mkdirs();
                File[] old = dir.listFiles();
                if (old != null) for (File f : old) f.delete();
                photo = FileProvider.getUriForFile(this, "in.lifeos.app.files", new File(dir, System.currentTimeMillis() + ".jpg"));
                pickPhoto.launch(new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, photo)
                    .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION));
            } else pickPhoto.launch(p.createIntent());
        } catch (ActivityNotFoundException e) { chooser = null; cb.onReceiveValue(null); }
    }

    // ---- voice ----

    private void heard(String text, boolean done, String error) { tell("heard", json("text", text, "done", done, "error", error)); }

    private void stopEars() { if (ears != null) { ears.destroy(); ears = null; } }

    private void listen() {
        if (!has(Manifest.permission.RECORD_AUDIO)) { askPermission.launch(new String[]{Manifest.permission.RECORD_AUDIO}); return; }
        if (!SpeechRecognizer.isRecognitionAvailable(this)) { heard("", true, "This phone has no voice typing. Type it instead"); return; }
        stopEars();
        ears = SpeechRecognizer.createSpeechRecognizer(this);
        ears.setRecognitionListener(new RecognitionListener() {
            private String best(Bundle b) { ArrayList<String> l = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION); return l == null || l.isEmpty() ? "" : l.get(0); }
            @Override public void onPartialResults(Bundle b) { if (!best(b).isEmpty()) heard(best(b), false, null); }
            @Override public void onResults(Bundle b) { heard(best(b), true, null); }
            @Override public void onError(int e) {
                heard("", true, e == SpeechRecognizer.ERROR_NETWORK || e == SpeechRecognizer.ERROR_NETWORK_TIMEOUT ? "Voice needs internet. Type it instead" : "Did not catch that. Try again");
            }
            @Override public void onReadyForSpeech(Bundle b) {}
            @Override public void onBeginningOfSpeech() {}
            @Override public void onRmsChanged(float v) {}
            @Override public void onBufferReceived(byte[] b) {}
            @Override public void onEndOfSpeech() {}
            @Override public void onEvent(int t, Bundle b) {}
        });
        ears.startListening(new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "en-IN").putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true));
    }

    // ---- lock, and no internet ----

    private boolean canLock() { return getSystemService(KeyguardManager.class).isDeviceSecure(); }

    private void makeCover() {
        cover = new LinearLayout(this);
        cover.setOrientation(LinearLayout.VERTICAL);
        cover.setGravity(Gravity.CENTER);
        cover.setBackgroundColor(GROUND);
        cover.setClickable(true);
        coverText = new TextView(this);
        coverText.setTextSize(20);
        coverText.setGravity(Gravity.CENTER);
        coverText.setTextColor(Color.WHITE);
        coverText.setPadding(64, 0, 64, 48);
        coverButton = new Button(this);
        coverButton.setAllCaps(false);
        coverButton.setOnClickListener(v -> { if (!unlocked) unlock(); else { failed = false; web.loadUrl(web.getUrl() != null && ours(Uri.parse(web.getUrl())) ? web.getUrl() : BuildConfig.SITE + "/m"); } });
        cover.addView(coverText, new LinearLayout.LayoutParams(-1, -2));
        cover.addView(coverButton, new LinearLayout.LayoutParams(-2, -2));
        root.addView(cover, new FrameLayout.LayoutParams(-1, -1));
    }

    private void showCover() {
        coverText.setText(!unlocked ? "Life OS is locked" : "No internet.\nPayments that arrive now are kept and sent later.");
        coverButton.setText(!unlocked ? "Unlock" : "Try again");
        cover.setVisibility(!unlocked || failed ? View.VISIBLE : View.GONE);
        web.setVisibility(!unlocked || failed ? View.INVISIBLE : View.VISIBLE);
    }

    @SuppressWarnings("deprecation")
    private void unlock() {
        if (unlocking) return;
        unlocking = true;
        new BiometricPrompt.Builder(this).setTitle("Open Life OS").setDeviceCredentialAllowed(true).build()
            .authenticate(new CancellationSignal(), getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) { unlocking = false; unlocked = true; showCover(); }
                @Override public void onAuthenticationError(int code, CharSequence why) { unlocking = false; }
            });
    }
}
