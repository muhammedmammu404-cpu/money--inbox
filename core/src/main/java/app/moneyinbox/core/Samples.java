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

/** Made-up messages in the person's own currency, so that a tester can look around before letting the app read their own. */
public final class Samples {
    private Samples() {}

    /**
     * Day of the month, sender, text. {12.50} is an amount, {~12.50} is one that varies by month, {d} is the message's own
     * date, {n} is five days later and {k} counts the EMIs. Amounts are in riyals, and SCALE turns them into believable ones elsewhere.
     */
    private static final Object[][] MONTHLY = {
        {1, "City Bank", "Salary of {6500} credited to account *4471 from NORTHWIND LTD on {d}. Balance: {7215.40}"},
        {1, "City Bank", "{900} debited from account *4471 on {d}. Payment to MAPLE HOUSE RENT"},
        {2, "City Bank", "{~214.35} spent at FRESH SUPERMARKET with card *4471 on {d}"},
        {3, "City Bank", "{~57.50} spent at CORNER RESTAURANT with card *4471 on {d}"},
        {4, "City Bank", "{~19} spent at COFFEE HOUSE with card *4471 on {d}"},
        {4, "City Bank", "{120} spent at FIT CLUB with card *4471 on {d}"},
        {5, "City Bank", "Bill payment of {~115} paid to CITY TELECOM from account *4471 on {d}"},
        {6, "City Bank", "Your car loan instalment {k} of 36 for {1150} has been debited from account *4471 on {d}"},
        {7, "City Bank", "{~60} spent at METRO FUEL with card *4471 on {d}"},
        {8, "Union Savings", "You received {1400} from ALEX MORGAN in account *8890 on {d}"},
        {9, "City Bank", "{~38.50} spent at PIZZA PLACE with card *4471 on {d}"},
        {10, "Union Savings", "Reminder: your home loan instalment of {420} is due on {n}. Please keep enough in account *8890"},
        {10, "City Bank", "{~22} spent at COFFEE HOUSE with card *4471 on {d}"},
        {11, "City Bank", "{~27} spent at UBER with card *4471 on {d}"},
        {12, "Union Savings", "{~84} paid to CITY ELECTRICITY from account *8890 on {d}"},
        {14, "City Bank", "{~18.50} spent at COFFEE HOUSE with card *4471 on {d}"},
        {15, "Union Savings", "Your home loan instalment of {420} has been debited from account *8890 on {d}. Balance: {1562.75}"},
        {16, "City Bank", "{~182.10} spent at FRESH SUPERMARKET with card *4471 on {d}"},
        {17, "City Bank", "{~26} spent at COFFEE HOUSE with card *4471 on {d}"},
        {18, "City Bank", "{~149} spent at AMAZON with card *4471 on {d}"},
        {19, "City Bank", "{~300} withdrawn at ATM with card *4471 on {d}"},
        {21, "City Bank", "{~24} spent at COFFEE HOUSE with card *4471 on {d}"},
        {22, "City Bank", "Refund of {49} from AMAZON credited to card *4471 on {d}"},
        {24, "City Bank", "{~96.75} spent at GREEN PHARMACY with card *4471 on {d}. Balance: {861.30}"},
        {25, "City Bank", "{~21} spent at COFFEE HOUSE with card *4471 on {d}"},
        {26, "City Bank", "{45} spent at NETFLIX with card *4471 on {d}"},
    };
    /** Roughly how many of a currency stand in for one riyal in a sample. One that isn't here uses 1. */
    private static final String SCALE = "USD=.5 EUR=.5 GBP=.4 CHF=.6 CAD=.6 AUD=.7 NZD=.7 SGD=.6 KWD=.1 BHD=.1 OMR=.1 JOD=.2 INR=8 PKR=30 LKR=40 NPR=15 BDT=15 "
            + "JPY=50 KRW=500 CNY=1 TWD=6 PHP=8 THB=5 IDR=2000 VND=4000 NGN=100 KES=15 UGX=500 TZS=400 EGP=5 TRY=8 RUB=15 HUF=70 IQD=300 IRR=20000 LBP=20000 "
            + "ARS=200 CLP=150 COP=700 PYG=1500 CRC=100 KZT=80 UZS=2000 AMD=80 MMK=400 KHR=800 LAK=4000 MNT=600 XAF=100 XOF=100 CDF=500 RWF=300 BIF=600 GNF=2000 "
            + "MGA=900 MWK=300 SYP=2000 YER=60 AFN=15 DZD=25 ISK=60 JMD=30 SLE=5 SOS=100 SSP=500 STN=5 LRD=40 AOA=150 VES=20 CUP=20 HTG=25";
    /** How much everyday spending differs in each month, this month first. */
    private static final double[] CHANGE = {1, 1.32, 0.9, 1.12, 0.74, 1.05};
    private static final Pattern AMOUNT = Pattern.compile("\\{(~?)(\\d+(?:\\.\\d+)?)\\}");

    static double scale(String code) {
        Matcher m = Pattern.compile("\\b" + code + "=([\\d.]+)").matcher(SCALE);
        return m.find() ? Double.parseDouble(m.group(1)) : 1;
    }

    private static String fill(String text, double change, String code) {
        double scale = scale(code);
        Matcher m = AMOUNT.matcher(text);
        StringBuffer out = new StringBuffer();
        while (m.find()) {
            double n = Double.parseDouble(m.group(2)) * scale * (m.group(1).isEmpty() ? 1 : change);
            String form = scale >= 5 ? "%,.0f" : Currencies.threeDecimals(code) ? "%,.3f" : "%,.2f";
            m.appendReplacement(out, code + " " + String.format(Locale.ROOT, form, n));
        }
        return m.appendTail(out).toString();
    }

    public static List<Message> messages(long now, String code) {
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
                out.add(new Message((String) row[1], fill((String) row[2], CHANGE[back], code).replace("{d}", date(c.getTime()))
                        .replace("{n}", date(next.getTime())).replace("{k}", String.valueOf(22 - back)), c.getTimeInMillis()));
            }
        }
        return out;
    }

    private static String date(Date d) { return new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(d); }

    /** Prints what the web preview needs. */
    public static void main(String[] args) {
        long now = System.currentTimeMillis();
        StringBuilder b = new StringBuilder("{\"codes\":" + Ledger.q(String.join(" ", Currencies.CODES)) + ",\"scale\":{");
        for (String code : Currencies.CODES) b.append(b.charAt(b.length() - 1) == '{' ? "" : ",").append(Ledger.q(code)).append(':').append(scale(code));
        System.out.println(b + "},\"ledger\":" + Ledger.build(messages(now, "SAR"), "SAR", Collections.<String, String>emptyMap(), now).toJson() + "}");
    }
}
