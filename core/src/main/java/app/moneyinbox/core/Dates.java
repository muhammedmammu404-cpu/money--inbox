package app.moneyinbox.core;

import java.util.Calendar;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

final class Dates {
    static final long DAY = 86_400_000L;
    private static final String MONTHS = "janfebmaraprmayjunjulaugsepoctnovdec";
    private static final Pattern YMD = Pattern.compile("(?<!\\d)(20\\d\\d)[-/.](\\d{1,2})[-/.](\\d{1,2})(?!\\d)");
    private static final Pattern DMY = Pattern.compile("(?<!\\d)(\\d{1,2})[-/.](\\d{1,2})[-/.](\\d{4}|\\d{2})(?!\\d)");
    private static final Pattern DMON = Pattern.compile(
            "(?<!\\d)(\\d{1,2})(?:st|nd|rd|th)?[-/ ]?(?:of )?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[-/, ]{0,2}(\\d{4}|\\d{2})?(?!\\d)");
    private static final Pattern MOND = Pattern.compile(
            "\\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* (\\d{1,2})(?:st|nd|rd|th)?(?:,? (\\d{4}))?(?!\\d)");

    private Dates() {}

    /** First date in lower-case text, as the start of that local day, or 0. */
    static long first(String text, long near, boolean monthFirst) {
        int at = Integer.MAX_VALUE;
        long found = 0;
        Matcher m = YMD.matcher(text);
        if (m.find()) { at = m.start(); found = day(num(m.group(1)), num(m.group(2)), num(m.group(3))); }
        m = DMY.matcher(text);
        if (m.find() && m.start() < at) {
            at = m.start();
            int a = num(m.group(1)), b = num(m.group(2)), y = year(m.group(3));
            found = monthFirst ? day(y, a, b) : day(y, b, a);
            if (found == 0) found = monthFirst ? day(y, b, a) : day(y, a, b);
        }
        m = DMON.matcher(text);
        if (m.find() && m.start() < at) {
            at = m.start();
            found = withYear(m.group(3), month(m.group(2)), num(m.group(1)), near);
        }
        m = MOND.matcher(text);
        if (m.find() && m.start() < at) found = withYear(m.group(3), month(m.group(1)), num(m.group(2)), near);
        return found;
    }

    private static long withYear(String year, int month, int day, long near) {
        if (year != null) return day(year(year), month, day);
        Calendar c = Calendar.getInstance();
        c.setTimeInMillis(near);
        long best = 0;
        for (int y = c.get(Calendar.YEAR) - 1; y <= c.get(Calendar.YEAR) + 1; y++) {
            long t = day(y, month, day);
            if (t != 0 && (best == 0 || Math.abs(t - near) < Math.abs(best - near))) best = t;
        }
        return best;
    }

    private static int num(String s) { return Integer.parseInt(s); }
    private static int year(String s) { int y = num(s); return y < 100 ? 2000 + y : y; }
    private static int month(String s) { return MONTHS.indexOf(s) / 3 + 1; }

    static long day(int year, int month, int day) {
        Calendar c = Calendar.getInstance();
        c.clear();
        c.setLenient(false);
        c.set(year, month - 1, day);
        try { return c.getTimeInMillis(); } catch (IllegalArgumentException notADate) { return 0; }
    }

    static long startOfDay(long t) {
        Calendar c = Calendar.getInstance();
        c.setTimeInMillis(t);
        c.set(Calendar.HOUR_OF_DAY, 0);
        c.set(Calendar.MINUTE, 0);
        c.set(Calendar.SECOND, 0);
        c.set(Calendar.MILLISECOND, 0);
        return c.getTimeInMillis();
    }

    static long plusMonths(long t, int n) {
        Calendar c = Calendar.getInstance();
        c.setTimeInMillis(t);
        c.add(Calendar.MONTH, n);
        return c.getTimeInMillis();
    }
}
