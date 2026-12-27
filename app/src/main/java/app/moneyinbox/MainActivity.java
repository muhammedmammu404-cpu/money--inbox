package app.moneyinbox;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.provider.Settings;
import android.util.Log;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.window.OnBackInvokedDispatcher;
import app.moneyinbox.core.Currencies;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONException;
import org.json.JSONObject;

/** A window onto the pages in assets/. The pages talk to the phone through {@link Bridge}. */
public final class MainActivity extends Activity {
    private static final int ASK_SMS = 1, ASK_NOTIFY = 2, UNLOCK = 3, TURN_ON_LOCK = 4;
    /** Long enough to answer a call or look at a message without unlocking again. */
    private static final long GRACE = 30_000;
    private final ExecutorService work = Executors.newSingleThreadExecutor();
    private WebView web;
    private Store store;
    private boolean ready, unlocked, asking;
    private long leftAt;
    private int bottomInset;
    private Integer sharedCount;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"}) // The pages are the app's own, and nothing else can load.
    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        store = new Store(this);
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.page));
        web.getSettings().setJavaScriptEnabled(true);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; }
            @Override public void onPageFinished(WebView v, String url) {
                ready = true;
                sendInset();
                if (sharedCount != null) js("Page.added(" + sharedCount + ")");
                sharedCount = null;
            }
        });
        web.addJavascriptInterface(new Bridge(), "Android");
        View root = getWindow().getDecorView().findViewById(android.R.id.content);
        root.setBackgroundColor(getColor(R.color.page));
        setContentView(web);
        secure();
        if (Build.VERSION.SDK_INT >= 30) {
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                Insets i = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                boolean typing = insets.isVisible(WindowInsets.Type.ime());
                // The page draws behind the navigation bar, so that its own bar reaches the edge.
                v.setPadding(i.left, i.top, i.right, typing ? i.bottom : 0);
                bottomInset = typing ? 0 : i.bottom;
                sendInset();
                return WindowInsets.CONSUMED;
            });
        }
        if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        web.loadUrl("file:///android_asset/index.html");
        if (state == null) takeShared(getIntent());
        Reminders.schedule(this);
    }

    @Override protected void onNewIntent(Intent intent) { super.onNewIntent(intent); takeShared(intent); }
    @SuppressLint("GestureBackNavigation") // Only Android 12 and older come here.
    @Override public void onBackPressed() { back(); }
    @Override protected void onStart() {
        super.onStart();
        if (!store.lock()) { unlocked = true; return; }
        if (unlocked && SystemClock.elapsedRealtime() - leftAt < GRACE) return;
        unlocked = false;
        web.setVisibility(View.INVISIBLE);
        if (!asking) ask(UNLOCK);
    }

    @Override protected void onStop() {
        super.onStop();
        if (unlocked) leftAt = SystemClock.elapsedRealtime();
    }

    /** Shows the phone's own fingerprint, face or PIN screen. */
    @SuppressWarnings("deprecation") // The replacement needs Android 11, and this works on every version the app supports.
    private void ask(int why) {
        Intent screen = getSystemService(KeyguardManager.class).createConfirmDeviceCredentialIntent(getString(R.string.app_name), "Confirm that it's you");
        if (screen != null) {
            asking = true;
            startActivityForResult(screen, why);
        } else if (why == TURN_ON_LOCK) {
            js("Page.noScreenLock()");
        } else {
            // The person removed their phone's screen lock, so there is nothing left to ask for.
            store.setLock(false);
            secure();
            show();
        }
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code != UNLOCK && code != TURN_ON_LOCK) return;
        asking = false;
        if (result == RESULT_OK) {
            if (code == TURN_ON_LOCK) { store.setLock(true); secure(); }
            show();
            js("Page.changed()");
        } else if (code == UNLOCK) {
            finish();
        }
    }

    private void show() {
        unlocked = true;
        web.setVisibility(View.VISIBLE);
    }

    /** While the lock is on, amounts stay out of screenshots and the recent apps list. */
    private void secure() {
        if (store.lock()) getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
    }

    private void sendInset() {
        js("document.documentElement.style.setProperty('--sb','" + Math.round(bottomInset / getResources().getDisplayMetrics().density) + "px')");
    }

    @Override protected void onRestart() { super.onRestart(); js("Page.changed()"); }
    @Override protected void onDestroy() { work.shutdown(); web.destroy(); super.onDestroy(); }

    private void back() { web.evaluateJavascript("Page.back()", used -> { if (!"true".equals(used)) finish(); }); }
    private void js(String code) { runOnUiThread(() -> { if (ready && !isDestroyed()) web.evaluateJavascript(code, null); }); }

    private void takeShared(Intent intent) {
        CharSequence text = Intent.ACTION_SEND.equals(intent.getAction()) ? intent.getCharSequenceExtra(Intent.EXTRA_TEXT) : null;
        if (text == null) return;
        int n = store.add(text.toString());
        if (n > 0) store.setSample(false);
        if (ready) js("Page.added(" + n + ")"); else sharedCount = n;
    }

    @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        boolean yes = results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED;
        if (code == ASK_NOTIFY && yes) { store.setReminders(true); Reminders.schedule(this); }
        js(yes ? "Page.changed()" : code == ASK_SMS ? "Page.denied()" : "Page.changed()");
    }

    private void openSettings(String action) {
        Intent i = new Intent(action);
        if (action.equals(Settings.ACTION_APPLICATION_DETAILS_SETTINGS)) i.setData(Uri.fromParts("package", getPackageName(), null));
        else i.putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
        startActivity(i);
    }

    private final class Bridge {
        @JavascriptInterface public String state() throws JSONException {
            return new JSONObject().put("name", getString(R.string.app_name)).put("version", BuildConfig.VERSION_NAME)
                    .put("now", System.currentTimeMillis()).put("canRead", BuildConfig.READS_SMS).put("granted", store.canReadSms())
                    .put("hidden", store.hidden()).put("lock", store.lock()).put("sample", store.sample()).put("added", !store.added().isEmpty())
                    .put("cash", store.cash()).put("plan", store.plan()).put("home", store.currency()).put("chosen", store.choseCurrency()).put("codes", String.join(" ", Currencies.CODES))
                    .put("reminders", store.reminders() && Reminders.allowed(MainActivity.this)).toString();
        }

        @JavascriptInterface public void load() {
            work.execute(() -> {
                try { js("Page.data(" + store.ledger().toJson() + ")"); } catch (RuntimeException e) { Log.e("MoneyInbox", "load failed", e); js("Page.data({entries:[],upcoming:[]})"); }
            });
        }

        @JavascriptInterface public void askRead() { runOnUiThread(() -> requestPermissions(new String[] {Manifest.permission.READ_SMS}, ASK_SMS)); }
        @JavascriptInterface public void appSettings() { runOnUiThread(() -> openSettings(Settings.ACTION_APPLICATION_DETAILS_SETTINGS)); }
        @JavascriptInterface public void setSample(boolean on) { store.setSample(on); }
        @JavascriptInterface public void setCash(String json) { store.setCash(json); }
        @JavascriptInterface public void setPlan(String json) { store.setPlan(json); }
        @JavascriptInterface public void setCurrency(String code) { store.setCurrency(code); }
        @JavascriptInterface public void setHidden(boolean on) { store.setHidden(on); }

        @JavascriptInterface public void setLock(boolean on) {
            runOnUiThread(() -> {
                if (on) { ask(TURN_ON_LOCK); return; }
                store.setLock(false);
                secure();
                js("Page.changed()");
            });
        }

        @JavascriptInterface public void correct(String key, String value) { store.correct(key, value); }
        @JavascriptInterface public int addText(String text) { return store.add(text); }
        @JavascriptInterface public void wipe() { store.wipe(); }

        @JavascriptInterface public void setReminders(boolean on) {
            runOnUiThread(() -> {
                if (on && !Reminders.allowed(MainActivity.this)) {
                    // After two refusals Android stops asking, so settings is the only way left.
                    if (store.firstTime("asked-notify") || shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS))
                        requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, ASK_NOTIFY);
                    else openSettings(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                    return;
                }
                store.setReminders(on);
                Reminders.schedule(MainActivity.this);
                js("Page.changed()");
            });
        }

        @JavascriptInterface public void share(String text) {
            runOnUiThread(() -> startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), null)));
        }
    }
}
