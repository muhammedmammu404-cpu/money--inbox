package app.moneyinbox;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.util.Log;
import app.moneyinbox.core.Ledger;
import java.text.DateFormat;
import java.text.NumberFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;

/** Looks once a day, at about nine, for EMIs and bills that are close. */
public final class Reminders extends BroadcastReceiver {
    private static final long DAY = 86_400_000L;
    private static final String CHANNEL = "due";

    static boolean allowed(Context c) {
        return Build.VERSION.SDK_INT < 33 || c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
    }

    static void schedule(Context c) {
        PendingIntent run = PendingIntent.getBroadcast(c, 0, new Intent(c, Reminders.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        AlarmManager alarms = c.getSystemService(AlarmManager.class);
        alarms.cancel(run);
        if (!new Store(c).reminders()) return;
        Calendar nine = Calendar.getInstance();
        nine.set(Calendar.HOUR_OF_DAY, 9);
        nine.set(Calendar.MINUTE, 0);
        if (nine.getTimeInMillis() <= System.currentTimeMillis()) nine.add(Calendar.DAY_OF_MONTH, 1);
        alarms.setInexactRepeating(AlarmManager.RTC_WAKEUP, nine.getTimeInMillis(), AlarmManager.INTERVAL_DAY, run);
    }

    @Override public void onReceive(Context c, Intent intent) {
        if (intent.getAction() != null) { schedule(c); return; }
        PendingResult result = goAsync();
        new Thread(() -> {
            try { check(c); } catch (RuntimeException e) { Log.e("Reminders", "check failed", e); } finally { result.finish(); }
        }).start();
    }

    private static void check(Context c) {
        Store store = new Store(c);
        if (!store.reminders() || store.sample() || !allowed(c)) return;
        Calendar midnight = Calendar.getInstance();
        midnight.set(Calendar.HOUR_OF_DAY, 0);
        midnight.set(Calendar.MINUTE, 0);
        midnight.set(Calendar.SECOND, 0);
        midnight.set(Calendar.MILLISECOND, 0);
        for (Ledger.Upcoming u : store.ledger().upcoming) {
            long left = Math.round((u.due - midnight.getTimeInMillis()) / (double) DAY);
            if (store.loanEnded(u.key, u.due) || store.leavesOut(u.bank)) continue;
            boolean overdue = u.status.equals("overdue");
            if (!overdue && (left < 0 || left > 3)) continue;
            String stage = overdue ? "overdue" : left == 0 ? "today" : "soon";
            if (store.firstTime(u.name + u.currency + u.amount + ":" + u.due + ":" + stage)) show(c, u, stage);
        }
    }

    private static void show(Context c, Ledger.Upcoming u, String stage) {
        NotificationManager manager = c.getSystemService(NotificationManager.class);
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            manager.createNotificationChannel(new NotificationChannel(CHANNEL, "EMIs and bills due", NotificationManager.IMPORTANCE_DEFAULT));
            b = new Notification.Builder(c, CHANNEL);
        } else {
            b = new Notification.Builder(c);
        }
        String what = u.name + (u.emi ? " EMI" : " bill");
        String when = stage.equals("today") ? "is due today" : stage.equals("overdue") ? "is overdue, your bank says"
                : (u.status.equals("expected") ? "is expected on " : "is due on ") + DateFormat.getDateInstance(DateFormat.MEDIUM).format(new Date(u.due));
        NumberFormat number = NumberFormat.getNumberInstance(u.currency.equals("INR") ? new Locale("en", "IN") : Locale.US);
        PendingIntent open = PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        manager.notify((what + u.amount).hashCode(), b.setSmallIcon(R.drawable.ic_notify).setColor(0xff1750e0)
                .setContentTitle(what + " " + when).setContentText(u.currency + " " + number.format(u.amount / 1000.0) + ". Keep enough in your account.")
                .setContentIntent(open).setAutoCancel(true).setVisibility(Notification.VISIBILITY_PRIVATE).build());
    }
}
