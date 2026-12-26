package app.moneyinbox.core;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Made-up messages, so that a tester can look around before letting the app read their own. */
public final class Samples {
    private Samples() {}

    /** Months back, day of month, sender, text. {12.50} is an amount that varies by month, {d} is the message's own date; {n} is five days later. */
    private static final Object[][] MONTHLY = {
        {1, "SNB-AlAhli", "Salary deposit\nAmount: SAR 6500.00\nTo: *4471\nFrom: GULF TRADING CO\nBalance: SAR 7,215.40\n{d}"},
        {1, "AlRajhiBank", "Local Transfer\nAmount: SR 900.00\nTo: ABDULLAH RENT\nFrom: 4471\n{d}"},
        {2, "AlRajhiBank", "PoS Purchase\nBy:1234;mada\nFrom:4471\nAmount:SR {214.35}\nAt:LULU HYPERMARKET\n{d}"},
        {3, "SNB-AlAhli", "شراء عبر نقاط البيع\nبطاقة: *1122\nمبلغ: SAR {57.50}\nلدى: AL BAIK\nفي: {d}"},
        {4, "AlRajhiBank", "Online Purchase\nBy:1234;mada\nFrom:4471\nAmount:SR {38.50}\nAt:Keeta\n{d}"},
        {5, "AlRajhiBank", "Bill Payment\nAmount: SR {115.00}\nBiller: STC\nFrom: 4471\n{d}"},
        {6, "AlRajhiBank", "Your loan instalment of SAR 1,150.00 has been debited from account *4471 on {d}. Al Rajhi Bank car loan"},
        {7, "AlRajhiBank", "PoS Purchase\nBy:1234;mada\nFrom:4471\nAmount:SR {60.00}\nAt:ALDREES PETROL\n{d}"},
        {8, "AlRajhiBank", "Outgoing transfer via Western Union\nAmount: SR 1200.00\nTo: FAMILY\nFrom: 4471\n{d}"},
        {9, "VM-HDFCBK-S", "Rs.52000.00 credited to HDFC Bank A/c XX8890 on {d} by a/c linked to VPA family@okhdfcbank (UPI Ref No 61{m}4455{m}01)"},
        {10, "AX-BAJAJF-S", "Reminder: your Bajaj Finance EMI of Rs.8,450 for loan ending 7712 is due on {n}. Please keep enough balance in your account."},
        {11, "AlRajhiBank", "Online Purchase\nBy:1234;mada\nFrom:4471\nAmount:SAR {27.00}\nAt:UBR* PENDING.UBER.COM\n{d}"},
        {12, "VM-HDFCBK-S", "Sent Rs.{1840.00}\nFrom HDFC Bank A/C *8890\nTo KSEB ELECTRICITY\nOn {d}\nRef 62{m}7781{m}22"},
        {15, "VM-HDFCBK-S", "UPDATE: INR 8,450.00 debited from HDFC Bank XX8890 on {d}. Info: ACH D- BAJAJ FINANCE LTD-7712. Avl bal:INR 31,204.00"},
        {16, "AlRajhiBank", "PoS Purchase\nBy:1234;mada\nFrom:4471\nAmount:SR {182.10}\nAt:PANDA SUPERMARKET\n{d}"},
        {17, "VM-HDFCBK-S", "Sent Rs.{640.00}\nFrom HDFC Bank A/C *8890\nTo APOLLO PHARMACY\nOn {d}\nRef 63{m}9012{m}33"},
        {18, "AlRajhiBank", "Online Purchase\nBy:1234;mada\nFrom:4471\nAmount:SR {149.00}\nAt:AMAZON SA\n{d}"},
        {19, "SNB-AlAhli", "سحب نقدي\nبطاقة: *1122\nمبلغ: SAR {300.00}\nصراف: الدمام\nفي: {d}"},
        {20, "VM-SBICRD-S", "Your SBI Card XX3321 statement is ready. Total due Rs.4,310.00, minimum due Rs.215.00, due on {n}."},
        {21, "AlRajhiBank", "PoS Purchase\nBy:1234;mada\nFrom:4471\nAmount:SR {24.00}\nAt:COFFEE HOUSE\n{d}\nBalance:SR 2,909.05"},
        {23, "VM-HDFCBK-S", "Payment of Rs.4310.00 towards your SBI credit card debited from A/c XX8890 on {d}. Ref 64{m}3310{m}44. Avl bal Rs.26,254.00"},
        {23, "AlRajhiBank", "Refund\nAmount: SR 49.00\nFrom: AMAZON SA\nTo: 4471\n{d}"},
        {24, "AlRajhiBank", "PoS Purchase\nBy:1234;mada\nFrom:4471\nAmount:SR {96.75}\nAt:NAHDI PHARMACY\n{d}\nBalance:SR 2,861.30"},
    };

    /** How much everyday spending differs in each month, this month first. */
    private static final double[] CHANGE = {1, 1.32, 0.9, 1.12, 0.74, 1.05};
    private static final Pattern VARIES = Pattern.compile("\\{(\\d+\\.\\d\\d)\\}");

    private static String vary(String text, double by) {
        Matcher m = VARIES.matcher(text);
        StringBuffer out = new StringBuffer();
        while (m.find()) m.appendReplacement(out, String.format(Locale.ROOT, "%.2f", Double.parseDouble(m.group(1)) * by));
        return m.appendTail(out).toString();
    }

    public static List<Message> messages(long now) {
        List<Message> out = new ArrayList<>();
        for (int back = CHANGE.length - 1; back >= 0; back--) {
            for (Object[] row : MONTHLY) {
                Calendar c = Calendar.getInstance();
                c.setTimeInMillis(now);
                c.set(Calendar.DAY_OF_MONTH, 1);
                c.add(Calendar.MONTH, -back);
                c.set(Calendar.DAY_OF_MONTH, (Integer) row[0]);
                c.set(Calendar.HOUR_OF_DAY, 9 + (Integer) row[0] % 9);
                c.set(Calendar.MINUTE, (Integer) row[0] * 7 % 60);
                if (c.getTimeInMillis() > now) continue;
                Calendar next = (Calendar) c.clone();
                next.add(Calendar.DAY_OF_MONTH, 5);
                String month = String.format(Locale.ROOT, "%02d", c.get(Calendar.MONTH) + 1);
                out.add(new Message((String) row[1], vary((String) row[2], CHANGE[back]).replace("{d}", date(c.getTime()))
                        .replace("{n}", date(next.getTime())).replace("{m}", month), c.getTimeInMillis()));
            }
        }
        return out;
    }

    private static String date(Date d) { return new SimpleDateFormat("dd-MM-yyyy", Locale.ROOT).format(d); }

    public static void main(String[] args) {
        long now = args.length > 0 ? Long.parseLong(args[0]) : System.currentTimeMillis();
        System.out.println(Ledger.build(messages(now), Collections.<String, String>emptyMap(), now).toJson());
    }
}
