package app.moneyinbox;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.util.Log;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.window.OnBackInvokedDispatcher;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONException;
import org.json.JSONObject;

/** A window onto the pages in assets/. The pages talk to the phone through {@link Bridge}. */
public final class MainActivity extends Activity {
    private static final int ASK_SMS = 1, ASK_NOTIFY = 2;
    private final ExecutorService work = Executors.newSingleThreadExecutor();
    private WebView web;
    private Store store;
    private boolean ready;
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
                if (sharedCount != null) js("Page.added(" + sharedCount + ")");
                sharedCount = null;
            }
        });
        web.addJavascriptInterface(new Bridge(), "Android");
        View root = getWindow().getDecorView().findViewById(android.R.id.content);
        setContentView(web);
        if (Build.VERSION.SDK_INT >= 30) {
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                Insets i = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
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
                    .put("sample", store.sample()).put("added", !store.added().isEmpty())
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
