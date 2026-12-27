package app.moneyinbox;

import android.Manifest;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.telephony.TelephonyManager;
import app.moneyinbox.core.Currencies;
import app.moneyinbox.core.Ledger;
import app.moneyinbox.core.Message;
import app.moneyinbox.core.Parser;
import app.moneyinbox.core.Samples;
import java.util.ArrayList;
import java.util.Currency;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;

/** What the app keeps (settings, corrections, added messages) and where its messages come from. SMS text is read each time and never saved. */
final class Store {
    private static final long YEAR = 366L * 86_400_000L;
    private final Context context;
    private final SharedPreferences settings, corrections;

    Store(Context context) {
        this.context = context.getApplicationContext();
        settings = this.context.getSharedPreferences("settings", Context.MODE_PRIVATE);
        corrections = this.context.getSharedPreferences("corrections", Context.MODE_PRIVATE);
    }

    boolean canReadSms() {
        return BuildConfig.READS_SMS && context.checkSelfPermission(Manifest.permission.READ_SMS) == PackageManager.PERMISSION_GRANTED;
    }

    boolean sample() { return settings.getBoolean("sample", false); }
    void setSample(boolean on) { settings.edit().putBoolean("sample", on).apply(); }
    boolean hidden() { return settings.getBoolean("hidden", false); }
    void setHidden(boolean on) { settings.edit().putBoolean("hidden", on).apply(); }
    boolean lock() { return settings.getBoolean("lock", false); }
    void setLock(boolean on) { settings.edit().putBoolean("lock", on).apply(); }
    boolean reminders() { return settings.getBoolean("reminders", false); }
    void setReminders(boolean on) { settings.edit().putBoolean("reminders", on).apply(); }
    boolean choseCurrency() { return settings.contains("currency"); }
    void setCurrency(String code) { if (Currencies.CODES.contains(code)) settings.edit().putString("currency", code).apply(); }

    /** The currency that the person picked or, until they do, the one of the country their SIM card or phone is set to. */
    String currency() {
        String chosen = settings.getString("currency", "");
        if (!chosen.isEmpty()) return chosen;
        TelephonyManager phone = context.getSystemService(TelephonyManager.class);
        String sim = phone == null || phone.getSimCountryIso() == null ? "" : phone.getSimCountryIso().toUpperCase(Locale.ROOT);
        for (String country : new String[] {sim, Locale.getDefault().getCountry()}) {
            try {
                Currency c = Currency.getInstance(new Locale("", country));
                if (c != null && Currencies.CODES.contains(c.getCurrencyCode())) return c.getCurrencyCode();
            } catch (IllegalArgumentException noSuchCountry) {
                // Try the next one.
            }
        }
        return "USD";
    }

    /** Cash payments and counts, as the page wrote them. */
    String cash() { return settings.getString("cash", ""); }
    void setCash(String json) { settings.edit().putString("cash", json).apply(); }
    /** Balances and the last EMI of each loan that the person typed, as the page wrote them. */
    String plan() { return settings.getString("plan", ""); }
    void setPlan(String json) { settings.edit().putString("plan", json).apply(); }
    /** True when the person said that the loan's last EMI is in an earlier month than this one. */
    boolean loanEnded(String loan, long due) {
        try {
            java.util.Calendar c = java.util.Calendar.getInstance();
            c.setTimeInMillis(due);
            return c.get(java.util.Calendar.YEAR) * 12 + c.get(java.util.Calendar.MONTH) > new org.json.JSONObject(plan()).getJSONObject("ends").getInt(loan);
        } catch (org.json.JSONException notSet) { return false; }
    }
    /** True when the person said that this bank isn't theirs. */
    boolean leavesOut(String bank) {
        try { return !new org.json.JSONObject(plan()).getJSONObject("use").optBoolean(bank, true); } catch (org.json.JSONException notSet) { return false; }
    }
    boolean firstTime(String notice) {
        if (settings.getBoolean("told:" + notice, false)) return false;
        settings.edit().putBoolean("told:" + notice, true).apply();
        return true;
    }

    void correct(String key, String value) {
        if (value.isEmpty()) corrections.edit().remove(key).apply(); else corrections.edit().putString(key, value).apply();
    }

    void wipe() {
        corrections.edit().clear().apply();
        settings.edit().remove("added").remove("cash").remove("plan").apply();
    }

    synchronized List<Message> added() {
        List<Message> out = new ArrayList<>();
        try {
            JSONArray all = new JSONArray(settings.getString("added", "[]"));
            for (int i = 0; i < all.length(); i++) out.add(new Message("", all.getJSONArray(i).getString(1), all.getJSONArray(i).getLong(0)));
        } catch (JSONException damaged) {
            // Show what could be read.
        }
        return out;
    }

    /** Keeps the payments found in pasted or shared text, and returns how many there were. */
    synchronized int add(String text) {
        List<Message> all = added();
        int found = 0;
        for (Message m : Message.split(text, currency(), System.currentTimeMillis())) {
            if (Parser.parse(m, currency()) == null) continue;
            found++;
            boolean known = false;
            for (Message old : all) known |= old.body.equals(m.body);
            if (!known) all.add(m);
        }
        JSONArray json = new JSONArray();
        for (Message m : all) json.put(new JSONArray().put(m.time).put(m.body));
        settings.edit().putString("added", json.toString()).apply();
        return found;
    }

    Ledger ledger() {
        long now = System.currentTimeMillis();
        List<Message> messages = sample() ? Samples.messages(now, currency()) : added();
        if (!sample() && canReadSms()) readInbox(messages, now - YEAR);
        Map<String, String> fixes = new HashMap<>();
        for (Map.Entry<String, ?> e : corrections.getAll().entrySet()) fixes.put(e.getKey(), String.valueOf(e.getValue()));
        return Ledger.build(messages, currency(), fixes, now);
    }

    private void readInbox(List<Message> out, long since) {
        try (Cursor c = context.getContentResolver().query(Uri.parse("content://sms/inbox"), new String[] {"address", "body", "date"},
                "date > ?", new String[] {Long.toString(since)}, "date DESC")) {
            while (c != null && c.moveToNext()) out.add(new Message(c.getString(0), c.getString(1), c.getLong(2)));
        }
    }
}
