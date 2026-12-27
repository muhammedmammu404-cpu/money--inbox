package app.moneyinbox;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import android.Manifest;
import android.app.Application;
import android.app.Notification;
import android.app.NotificationManager;
import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Intent;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import app.moneyinbox.core.Entry;
import app.moneyinbox.core.Ledger;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.Shadows;
import org.robolectric.annotation.Config;

/** Runs the Android part against a made-up SMS inbox. */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = {26, 34})
public class PhoneTest {
    private static final long DAY = 86_400_000L;
    private Application app;

    public static final class Inbox extends ContentProvider {
        @Override public boolean onCreate() { return true; }
        @Override public Cursor query(Uri uri, String[] columns, String where, String[] args, String order) {
            assertEquals("content://sms/inbox", uri.toString());
            long now = System.currentTimeMillis();
            String due = new SimpleDateFormat("dd-MM-yyyy", Locale.ROOT).format(new Date(now + 2 * DAY));
            MatrixCursor c = new MatrixCursor(columns);
            c.addRow(new Object[] {"HDFCBK", "Rs.250.00 debited from A/c XX1234 to VPA swiggy@icici. UPI Ref 634512345678", now - 1000});
            c.addRow(new Object[] {"BAJAJF", "Your Bajaj Finance EMI of Rs.8,450 for loan ending 7712 is due on " + due, now - 2000});
            c.addRow(new Object[] {"SBIINB", "INR 45,000.00 credited to your A/c XX9876 NEFT SALARY ACME", now - 3000});
            c.addRow(new Object[] {"+15551234567", "I sent Rs 500 to your account", now - 4000});
            c.addRow(new Object[] {null, null, now - 5000});
            return c;
        }
        @Override public String getType(Uri uri) { return null; }
        @Override public Uri insert(Uri uri, ContentValues v) { throw new AssertionError("the app must not write SMS"); }
        @Override public int delete(Uri uri, String w, String[] a) { throw new AssertionError("the app must not delete SMS"); }
        @Override public int update(Uri uri, ContentValues v, String w, String[] a) { throw new AssertionError("the app must not change SMS"); }
    }

    @Before public void setUp() {
        app = RuntimeEnvironment.getApplication();
        Robolectric.setupContentProvider(Inbox.class, "sms");
    }

    private void allow(String permission) { Shadows.shadowOf(app).grantPermissions(permission); }

    @Test public void readsTheInboxOnlyWhenAllowed() {
        assertTrue(new Store(app).ledger().entries.isEmpty());
        allow(Manifest.permission.READ_SMS);
        Ledger l = new Store(app).ledger();
        assertEquals(3, l.entries.size());
        assertEquals(Entry.Type.EXPENSE, l.entries.get(0).type);
        assertEquals("Bajaj Finance", l.upcoming.get(0).name);
    }

    @Test public void remindsOnceForAnEmiDueInTwoDays() throws Exception {
        allow(Manifest.permission.READ_SMS);
        allow(Manifest.permission.POST_NOTIFICATIONS);
        new Store(app).setReminders(true);
        for (int i = 0; i < 2; i++) {
            java.lang.reflect.Method check = Reminders.class.getDeclaredMethod("check", android.content.Context.class);
            check.setAccessible(true);
            check.invoke(null, app);
            NotificationManager m = app.getSystemService(NotificationManager.class);
            assertEquals(i == 0 ? 1 : 0, Shadows.shadowOf(m).size());
            if (i == 0) {
                Notification n = Shadows.shadowOf(m).getAllNotifications().get(0);
                assertTrue(n.extras.getString(Notification.EXTRA_TITLE), n.extras.getString(Notification.EXTRA_TITLE).startsWith("Bajaj Finance EMI is due on "));
                assertEquals("INR 8,450. Keep enough in your account.", n.extras.getString(Notification.EXTRA_TEXT));
                m.cancelAll();
            }
        }
    }

    @Test public void loanEndsInTheMonthThePersonTyped() {
        Store store = new Store(app);
        long due = new java.util.GregorianCalendar(2026, 11, 5).getTimeInMillis();
        assertFalse(store.loanEnded("emi:INR1", due));
        store.setPlan("{\"ends\":{\"emi:INR1\":" + (2026 * 12 + 11) + "}}");
        assertFalse(store.loanEnded("emi:INR1", due));
        store.setPlan("{\"ends\":{\"emi:INR1\":" + (2026 * 12 + 10) + "}}");
        assertTrue(store.loanEnded("emi:INR1", due));
        assertFalse(store.loanEnded("emi:INR2", due));
    }

    @Test public void dailyCheckIsSetOnlyWhenRemindersAreOn() {
        android.app.AlarmManager alarms = app.getSystemService(android.app.AlarmManager.class);
        Reminders.schedule(app);
        assertTrue(Shadows.shadowOf(alarms).getScheduledAlarms().isEmpty());
        new Store(app).setReminders(true);
        new Reminders().onReceive(app, new Intent(Intent.ACTION_BOOT_COMPLETED));
        assertEquals(1, Shadows.shadowOf(alarms).getScheduledAlarms().size());
    }

    @Test public void sharedMessageIsAddedOnceAndCanBeWiped() {
        Store store = new Store(app);
        Intent share = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, "Rs.99 debited from A/c XX1234 to VPA a@b");
        Robolectric.buildActivity(MainActivity.class, share).setup();
        Robolectric.buildActivity(MainActivity.class, share).setup();
        assertEquals(1, store.ledger().entries.size());
        assertEquals(0, store.add("hello there"));
        store.setCash("{\"since\":1,\"list\":[]}");
        assertEquals("{\"since\":1,\"list\":[]}", new Store(app).cash());
        store.setPlan("{\"ids\":{}}");
        assertEquals("{\"ids\":{}}", new Store(app).plan());
        store.wipe();
        assertEquals("", new Store(app).plan());
        assertTrue(store.ledger().entries.isEmpty());
        assertEquals("", new Store(app).cash());
    }

    @Test public void lockHidesThePageUntilThePersonConfirms() {
        android.app.KeyguardManager phone = app.getSystemService(android.app.KeyguardManager.class);
        Shadows.shadowOf(phone).setIsDeviceSecure(true);
        new Store(app).setLock(true);
        org.robolectric.android.controller.ActivityController<MainActivity> c = Robolectric.buildActivity(MainActivity.class).setup();
        MainActivity a = c.get();
        android.view.View page = ((android.view.ViewGroup) a.findViewById(android.R.id.content)).getChildAt(0);
        assertEquals(android.view.View.INVISIBLE, page.getVisibility());
        assertTrue((a.getWindow().getAttributes().flags & android.view.WindowManager.LayoutParams.FLAG_SECURE) != 0);
        org.robolectric.shadows.ShadowActivity.IntentForResult asked = Shadows.shadowOf(a).getNextStartedActivityForResult();
        a.onActivityResult(asked.requestCode, android.app.Activity.RESULT_OK, null);
        assertEquals(android.view.View.VISIBLE, page.getVisibility());
        c.pause().stop();
        org.robolectric.shadows.ShadowSystemClock.advanceBy(java.time.Duration.ofSeconds(31));
        c.restart().start();
        assertEquals(android.view.View.INVISIBLE, page.getVisibility());
        a.onActivityResult(asked.requestCode, android.app.Activity.RESULT_CANCELED, null);
        assertTrue(a.isFinishing());
    }

    @Test public void startsWithTheCountrysCurrencyAndKeepsTheOneChosen() {
        Shadows.shadowOf(app.getSystemService(android.telephony.TelephonyManager.class)).setSimCountryIso("sa");
        Store store = new Store(app);
        assertEquals("SAR", store.currency());
        assertFalse(store.choseCurrency());
        store.setCurrency("CAD");
        store.setCurrency("not a currency");
        assertEquals("CAD", new Store(app).currency());
        assertTrue(store.choseCurrency());
        assertEquals(1, store.add("Purchase of $20.00 at TIM HORTONS with card ending 1234"));
        assertEquals("CAD", store.ledger().entries.get(0).currency);
        store.setSample(true);
        assertEquals("CAD", store.ledger().entries.get(0).currency);
    }

    @Test public void correctionsAndSampleData() {
        allow(Manifest.permission.READ_SMS);
        Store store = new Store(app);
        store.correct("party:out:swiggy@icici", "EXPENSE|Groceries");
        assertEquals("Groceries", store.ledger().entries.get(0).category);
        store.setSample(true);
        assertTrue(store.ledger().entries.size() > 30);
        store.setSample(false);
        assertFalse(store.ledger().entries.size() > 30);
    }
}
