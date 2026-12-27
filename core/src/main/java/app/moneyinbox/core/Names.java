package app.moneyinbox.core;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Bank, currency and category names. */
final class Names {
    private Names() {}

    private static final Set<String> INDIAN = new HashSet<>(Arrays.asList("HDFC Bank", "ICICI Bank", "SBI", "Axis Bank", "Kotak Bank", "PNB", "Bank of Baroda",
            "Canara Bank", "Federal Bank", "Yes Bank", "IDFC First Bank", "IndusInd Bank", "South Indian Bank", "Bajaj Finance", "Paytm"));

    /** Pattern for a sender ID or message text, then the bank's name. */
    private static final String[][] BANKS = {
        {"hdfc", "HDFC Bank"}, {"icici", "ICICI Bank"}, {"\\bsbi|sbi(?:inb|upi|psg|crd)|cbssbi|atmsbi|state bank of india", "SBI"},
        {"axis ?b", "Axis Bank"}, {"kotak", "Kotak Bank"}, {"pnbsms|punjab national", "PNB"}, {"bobtxn|bobsms|bank of baroda", "Bank of Baroda"},
        {"canbnk|canara", "Canara Bank"}, {"fedbnk|federal bank", "Federal Bank"}, {"yesbnk|yes bank", "Yes Bank"}, {"idfc", "IDFC First Bank"},
        {"indus(?:b|ind)", "IndusInd Bank"}, {"sibsms|south indian bank", "South Indian Bank"}, {"unionb|union bank", "Union Bank"},
        {"bajaj|bajajf", "Bajaj Finance"}, {"paytm", "Paytm"}, {"rajhi|الراجحي", "Al Rajhi Bank"}, {"\\bsnb\\b|snb-|alahli|الأهلي", "SNB"},
        {"riyad ?bank|بنك الرياض", "Riyad Bank"}, {"alinma|الإنماء|الانماء", "Alinma Bank"}, {"\\bsab\\b", "SAB"}, {"stc ?(?:bank|pay)", "STC Bank"},
        {"albilad|البلاد", "Bank Albilad"}, {"aljazira|الجزيرة", "Bank AlJazira"}, {"\\banb\\b", "ANB"}, {"\\burpay\\b", "urpay"}, {"\\bbarq\\b|برق", "barq"}, {"mobily ?pay|موبايلي باي", "Mobily Pay"},
        {"emirates ?nbd|enbd", "Emirates NBD"}, {"\\badcb\\b", "ADCB"}, {"\\bfab\\b", "FAB"}, {"mashreq", "Mashreq"}, {"\\bqnb\\b", "QNB"},
    };
    private static final String[][] WALLETS = {{"\\bbarq\\b|برق", "barq"}, {"\\burpay\\b", "urpay"}, {"\\bstc ?(?:pay|bank)\\b", "STC Bank"}, {"mobily ?pay|موبايلي باي", "Mobily Pay"}};
    /** Phone companies also write about a balance, payments and their own wallet app, but they hold nobody's money. */
    private static final Pattern PHONE_COMPANY = Pattern.compile("^(?:[a-z]{2}-)?(?:mobily|stc|zain|salam|lebara|virgin ?mobile|airtel|jio\\w*|vodafone|vi|bsnl|du|etisalat|ooredoo|omantel|batelco)(?: ?ksa)?(?:-[a-z])?$", Pattern.CASE_INSENSITIVE);
    private static final String[][] CATEGORIES = {
        {"Food", "swiggy|zomato|restaurant|cafe|coffee|starbucks|pizza|burger|kfc|mcdonald|dominos|baik|hungerstation|jahez|keeta|bakery|biryani|kitchen|food|مطعم|مطاعم|قهوة|مخبز"},
        {"Groceries", "bigbasket|blinkit|zepto|grofers|dmart|grocer|supermarket|hypermarket|lulu|panda|othaim|carrefour|danube|tamimi|farm|kirana|بقالة|تموينات|أسواق|بنده"},
        {"Fuel", "petrol|fuel|indian ?oil|bharat petro|hpcl|bpcl|iocl|\\bhp pay|aldrees|petromin|\\bsasco|naft|محطة|وقود"},
        {"Travel", "uber|ola\\b|careem|rapido|irctc|railway|metro|indigo|air ?india|saudia|flynas|flyadeal|makemytrip|redbus|fastag|airline|taxi|bolt|jeeny"},
        {"Phone and internet", "airtel|\\bjio|vodafone|\\bvi\\b|bsnl|recharge|broadband|\\bstc\\b|mobily|zain|lebara|telecom"},
        {"Bills", "electric|\\bkseb|bescom|tneb|water|\\bgas\\b|\\bbill|sadad|\\bsec\\b|كهرباء|مياه|فاتورة|سداد"},
        {"Rent", "\\brent\\b|ejar|landlord|nobroker|إيجار|ايجار"},
        {"Health", "pharma|apollo|medplus|hospital|clinic|nahdi|dawaa|medical|صيدلية|مستشفى"},
        {"Shopping", "amazon|amzn|flipkart|myntra|ajio|meesho|noon|jarir|extra\\b|ikea|\\bmall|store|\\bshein|temu|decathlon|tabby|tamara|namshi"},
        {"Entertainment", "netflix|spotify|hotstar|prime video|youtube|bookmyshow|cinema|steam|playstation|shahid"},
        {"Savings and investments", "\\bsip\\b|mutual fund|zerodha|groww|upstox"},
        {"Insurance", "\\blic\\b|insurance|premium|تأمين"},
        {"Family and transfers", "western union|remit|enjaz|tahweel|mobily pay|حوالة"},
    };
    private static final Pattern[] BANK_RE = compile(BANKS, 0);
    private static final Pattern[] CATEGORY_RE = compile(CATEGORIES, 1);
    /** Card alerts write it as "UBR* PENDING.UBER.COM" and in other ways. */
    private static final Pattern UBER = Pattern.compile("\\buber\\b|^ubr\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern SHORT = Pattern.compile("\\b(?:Stc|Kseb|Kfc|Sa|Ae|Uae|Ksa|Atm|Lic|Ikea|Sbi|Hdfc|Icici|Llc|Wll|Irctc|Bsnl)\\b");
    private static final Pattern SENT = Pattern.compile("@|\\btransfer|\\bsent\\b|\\btrf\\b|حوالة", Pattern.CASE_INSENSITIVE);

    private static Pattern[] compile(String[][] rows, int column) {
        Pattern[] out = new Pattern[rows.length];
        for (int i = 0; i < rows.length; i++) out[i] = Pattern.compile(rows[i][column], Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
        return out;
    }

    static String bank(String sender, String body) {
        for (int i = 0; i < BANKS.length; i++) if (BANK_RE[i].matcher(sender).find()) return BANKS[i][1];
        // A wallet app that another sender mentions is an advert, or the other side of a payment.
        for (int i = 0; i < BANKS.length; i++) if (BANK_RE[i].matcher(body).find() && (sender.isEmpty() || wallet(BANKS[i][1]).isEmpty())) return BANKS[i][1];
        // Any other bank in the world: the sender's name is the best one there is. Indian senders look like VM-ABCBNK-S.
        String name = sender.replaceAll("(?i)^[a-z]{2}-(?=.{3})|-[a-z]$", "").trim();
        return name.matches(".*\\p{L}.*") ? tidy(name) : "";
    }

    /** The wallet app that a payment went to, or "" when it went anywhere else. */
    static String wallet(String party) {
        for (String[] w : WALLETS) if (Pattern.compile(w[0], Pattern.CASE_INSENSITIVE).matcher(party).find()) return w[1];
        return "";
    }

    static boolean isPhoneCompany(String sender) { return PHONE_COMPANY.matcher(sender.trim()).matches(); }

    /** False for a name that was only taken from the sender, which can also be a shop. */
    static boolean isKnown(String bank) {
        for (String[] b : BANKS) if (b[1].equals(bank)) return true;
        return false;
    }

    static boolean isIndian(String bank) { return INDIAN.contains(bank); }

    static String category(String party, String text) {
        for (int i = 0; i < CATEGORIES.length; i++) if (CATEGORY_RE[i].matcher(party).find()) return CATEGORIES[i][0];
        if (Pattern.compile("bill payment|سداد فاتورة|مدفوعات", Pattern.CASE_INSENSITIVE).matcher(text).find()) return "Bills";
        return SENT.matcher(text).find() ? "Family and transfers" : "Other";
    }

    /** "SWIGGY LTD" to "Swiggy Ltd"; leaves mixed-case names and payment addresses alone. */
    static String tidy(String s) {
        s = s.trim().replaceAll("\\s+", " ").replaceAll("[\\s*:;,/-]+$", "");
        if (s.contains("@")) return s;
        if (UBER.matcher(s).find()) return "Uber";
        if (!s.equals(s.toUpperCase(Locale.ROOT)) && !s.equals(s.toLowerCase(Locale.ROOT))) return s;
        StringBuilder b = new StringBuilder();
        boolean start = true;
        for (char c : s.toLowerCase(Locale.ROOT).toCharArray()) {
            b.append(start ? Character.toUpperCase(c) : c);
            start = !Character.isLetterOrDigit(c) && c != '\'';
        }
        Matcher m = SHORT.matcher(b);
        StringBuffer out = new StringBuffer();
        while (m.find()) m.appendReplacement(out, m.group().toUpperCase(Locale.ROOT));
        return m.appendTail(out).toString();
    }
}
