package app.moneyinbox.core;

import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/** The world's currencies, and the ways that bank messages write them. */
public final class Currencies {
    private Currencies() {}

    public static final List<String> CODES = Collections.unmodifiableList(Arrays.asList((
            "AED AFN ALL AMD AOA ARS AUD AWG AZN BAM BBD BDT BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF CLP CNY COP CRC "
            + "CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HTG HUF IDR ILS INR IQD IRR "
            + "ISK JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK "
            + "MXN MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SHP SLE "
            + "SOS SRD SSP STN SVC SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX USD UYU UZS VES VND VUV WST XAF XCD XOF XPF YER "
            + "ZAR ZMW ZWG").split(" ")));
    private static final Set<String> THREE_DECIMALS = new HashSet<>(Arrays.asList("BHD", "IQD", "JOD", "KWD", "LYD", "OMR", "TND"));
    /** Codes that are also everyday words in capitals, so they count only when they are the person's own currency. */
    private static final Set<String> WORDS = new HashSet<>(Arrays.asList("ALL", "TOP", "CUP", "SOS"));
    private static final String DOLLARS = "USD CAD AUD NZD SGD HKD TWD MXN ARS CLP COP UYU JMD BBD BSD BZD BMD BND FJD GYD KYD LRD NAD SBD SRD TTD XCD";

    /** Pattern, then what it can mean: the usual one first, or - when it counts only as the person's own currency. */
    private static final String[][] SIGNS = {
        {"₹", "INR"}, {"nrs\\.?", "NPR"}, {"pkrs\\.?", "PKR"}, {"rs\\.?|₨", "INR PKR LKR NPR MUR SCR"},
        {"us\\$|usd\\$", "USD"}, {"ca?\\$", "CAD"}, {"au?\\$", "AUD"}, {"nz\\$", "NZD"}, {"s\\$", "SGD"}, {"hk\\$", "HKD"}, {"nt\\$", "TWD"},
        {"mx\\$", "MXN"}, {"r\\$", "BRL"}, {"\\$", DOLLARS}, {"€", "EUR"}, {"£", "GBP EGP GIP FKP SHP SYP LBP"}, {"¥|￥", "JPY CNY"}, {"rmb", "CNY"},
        {"sr|\\u20c1|ر\\.?\\s?س\\.?", "SAR"}, {"ر\\.\\s?ق\\.?", "QAR"}, {"ر\\.\\s?ع\\.?", "OMR"}, {"ريال", "SAR QAR OMR YER"}, {"qr", "QAR"}, {"kd|د\\.\\s?ك\\.?", "KWD"},
        {"bd|د\\.\\s?ب\\.?", "BHD"}, {"dhs?\\.?|درهم", "AED MAD"}, {"د\\.\\s?إ\\.?", "AED"}, {"دينار", "KWD BHD JOD IQD TND DZD LYD"}, {"جنيه|ج\\.\\s?م\\.?|le", "EGP"},
        {"₺|tl", "TRY"}, {"₦", "NGN"}, {"(?:gh)?₵", "GHS"}, {"kshs?\\.?", "KES"}, {"tshs?\\.?", "TZS"}, {"ushs?\\.?", "UGX"}, {"₱", "PHP"}, {"₩", "KRW"}, {"₫", "VND"},
        {"฿", "THB"}, {"₽", "RUB"}, {"₴", "UAH"}, {"zł", "PLN"}, {"kč", "CZK"}, {"rm", "MYR"}, {"rp\\.?", "IDR"}, {"tk\\.?|৳", "BDT"}, {"₪", "ILS"}, {"₸", "KZT"},
        {"₾", "GEL"}, {"₼", "AZN"}, {"₭", "LAK"}, {"₮", "MNT"}, {"៛", "KHR"}, {"s/\\.?", "PEN"}, {"kr\\.?", "SEK NOK DKK ISK"},
        {"r", "- ZAR"}, {"n", "- NGN"}, {"ft", "- HUF"}, {"lei", "- RON MDL"}, {"fr\\.?", "- CHF"}, {"birr", "- ETB"}, {"q", "- GTQ"}, {"k", "- ZMW PGK MMK"},
    };
    private static final Pattern[] SIGN_RE = new Pattern[SIGNS.length];
    /** Matches any currency. Three-letter codes must be in capitals or be common enough to be safe in small letters. */
    static final String ANY;

    static {
        StringBuilder b = new StringBuilder("(?-i:" + String.join("|", CODES) + ")|inr|sar|aed|usd|eur|gbp|qar|kwd|bhd|omr|pkr|php|ngn|kes");
        for (int i = 0; i < SIGNS.length; i++) {
            SIGN_RE[i] = Pattern.compile(SIGNS[i][0], Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
            b.append('|').append(SIGNS[i][0]);
        }
        ANY = b.toString();
    }

    /** The code for what a message wrote, or "" when it isn't a currency for this person. */
    static String code(String written, String home) {
        String s = written.trim(), upper = s.toUpperCase(Locale.ROOT);
        if (CODES.contains(upper)) return WORDS.contains(upper) && !upper.equals(home) ? "" : upper;
        for (int i = 0; i < SIGNS.length; i++) {
            if (!SIGN_RE[i].matcher(s).matches()) continue;
            List<String> means = Arrays.asList(SIGNS[i][1].split(" "));
            if (means.contains(home)) return home;
            return means.get(0).equals("-") ? "" : means.get(0);
        }
        return "";
    }

    static boolean threeDecimals(String code) { return THREE_DECIMALS.contains(code); }

    /**
     * An amount in thousandths, or -1. Reads 1,234.56 and 1.234,56 and 1 234,56 and 1,00,000. A single mark with three digits
     * after it separates thousands, except a point in a currency that has three decimals.
     */
    static long thousandths(String number, String code) {
        String s = number.replace(" ", "").replace("'", "");
        int point = s.lastIndexOf('.'), comma = s.lastIndexOf(',');
        int decimal = -1;
        if (point >= 0 && comma >= 0) {
            decimal = Math.max(point, comma);
        } else if (point >= 0 || comma >= 0) {
            int at = Math.max(point, comma), after = s.length() - at - 1;
            boolean once = s.indexOf(s.charAt(at)) == at;
            if (once && (after < 3 || point >= 0 && after == 3 && threeDecimals(code))) decimal = at;
        }
        String whole = (decimal < 0 ? s : s.substring(0, decimal)).replaceAll("[.,]", "");
        String part = decimal < 0 ? "" : s.substring(decimal + 1);
        if (whole.isEmpty() || whole.length() > 14 || part.length() > 3) return -1;
        return Long.parseLong(whole) * 1000 + Long.parseLong((part + "000").substring(0, 3));
    }
}
