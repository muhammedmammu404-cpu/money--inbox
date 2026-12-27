package app.moneyinbox.core;

import app.moneyinbox.core.Entry.Type;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Turns one bank message, in English or Arabic, into an {@link Entry}, or null when it isn't about money that moved or is due. */
public final class Parser {
    private Parser() {}

    private static Pattern p(String re) { return Pattern.compile(re, Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE); }
    private static boolean has(Pattern re, String s) { return re.matcher(s).find(); }

    private static final Pattern PHONE = p("^\\+?[\\d\\s-]{8,}$");
    private static final Pattern PROMO_SENDER = p("-P$");

    private static final Pattern WARNING = p("(?:never|do not|don't|dont|not to)\\s+(?:share|disclose)[^.\\n]*|(?:لا تشارك|لا تفصح)[^.\\n]*");
    private static final Pattern OTP = p("\\botp\\b|one[- ]?time (?:pass|pin|code)|verification code|security code|رمز التحقق|رمز التفعيل|رمز الشراء|الرمز السري|كلمة المرور|رمز:");
    private static final Pattern REQUEST = p("has requested|requested money|requesting (?:rs|inr|sar|money|payment)|collect request|payment request");
    private static final Pattern PROMO = p("apply now|pre-?approved|\\beligible\\b|special offer|cashback (?:of )?up ?to|\\d% (?:off|cashback)|flat \\d|instant loan|get (?:a |an )?(?:personal |home |car |instant )?loan|t&c|\\bwin (?:a|an|up)\\b|get up to|احصل على|اربح|عرض خاص|قدم الآن");
    private static final Pattern CONVERT = p("convert[^\\n]*|no[- ]cost emi[^.\\n]*|(?:pay|repay) in [^.\\n]*emi[^.\\n]*");
    private static final Pattern FAILED = p("declined|\\bfailed\\b|unsuccessful|insufficient|could not be|not been processed|\\brejected\\b|مرفوض|غير كاف|لم تتم|فشل");

    private static final Pattern EMI = p("\\bemis?\\b|\\be\\.m\\.i|instal?lment|equated|\\bloan\\b|قسط|أقساط|تمويل");
    private static final Pattern LENDER_DEBIT = p("\\b(?:nach|ach|ecs|e-?mandate|auto-?debit)\\b.*\\b(?:finance|finserv|fincorp|housing|capital|lending|credit ltd|loan)\\b");
    private static final Pattern OVERDUE = p("overdue|bounced|\\bunpaid\\b|\\bmissed\\b|dishonou?red|\\breturned\\b|not (?:been )?received|past due|متأخر");
    private static final Pattern FUTURE = p("will be (?:auto-?)?(?:debited|deducted|presented|charged)|\\bdue (?:on|by|date|for|is|amount|amt)|\\bis due\\b|\\btotal due|\\bupcoming\\b|scheduled|\\breminder\\b|payable|pay by|مستحق|سيتم|موعد السداد|استحقاق");
    private static final Pattern WILL = p("(?:will|to|shall) be (?:auto-?)?(?:debited|deducted|presented|charged|credited|paid)|سيتم [^.\\n]*");
    private static final Pattern BILL = p("credit card|\\bcard\\b|statement|\\bbill\\b|electricity|broadband|postpaid|فاتورة|بطاقة");
    private static final Pattern LENDER_THANKS = p("(?:received|thank you for)[^.\\n]*(?:emi|instal?lment|loan)|(?:emi|instal?lment|loan)[^.\\n]*(?:received|successfully paid|has been paid|is paid)|تم سداد");

    private static final Pattern DEBIT = p("\\bdebited\\b|\\bspent\\b|\\bpaid\\b|\\bsent\\b|withdrawn|withdrawal|\\bwithdrew\\b|\\bpurchase\\b|\\bdebit\\b(?! card)|deducted|\\btransferred\\b|\\b(?:local|internal|sarie) transfer\\b|outgoing|outward|\\bcharged\\b|\\bused (?:for|at)\\b|bill payment|(?m:^\\s*pos\\b)|\\btxn of\\b|\\btransaction of\\b|\\bmade an? (?:[^.\\n]|\\.\\d)*(?:transaction|payment)|\\d ?(?-i:DR)\\b|شراء|خصم|سحب|صادرة|سداد|دفع|مدفوعات|تحويل (?:urpay|الى|إلى)|حوالة (?:محلية|داخلية)(?!\\s*واردة)");
    private static final Pattern CREDIT = p("\\bcredited\\b|\\breceived\\b|\\bdeposit(?:ed)?\\b|\\bincoming\\b|inward|credit transfer|salary|\\brefund|\\breversed\\b|\\breversal\\b|\\breverse transaction|\\d ?(?-i:CR)\\b|إيداع|ايداع|واردة|راتب|رواتب|استرداد|إضافة");
    private static final Pattern REFUND = p("refund|\\breversed\\b|\\breversal\\b|\\breverse transaction|cashback|استرداد|استرجاع|عكسية|عكس (?:عملية|شراء)|[إا]عادة شراء|مرتجع");
    private static final Pattern SALARY = p("\\bsalary\\b|\\bsal\\b|payroll|\\bwages\\b|راتب|رواتب");
    private static final Pattern CARD_PAYMENT = p("payment[^\\n]*received[^\\n]*(?:credit )?card|received[^\\n]*payment[^\\n]*card|(?:towards|to) (?:your )?[^.\\n]*credit card|credit card (?:bill )?payment|\\bcc payment\\b|سداد بطاقة|سداد البطاقة");
    private static final Pattern OWN = p("own account|between your accounts|self transfer|بين حساباتك|بين حساباتي");
    private static final Pattern ATM = p("\\batm\\b|cash withdrawal|withdrawn|\\bwithdrawal\\b|سحب نقدي|صراف|سحب:");

    private static final String CUR = Currencies.ANY;
    private static final String NUM = "(\\d{1,3}(?: \\d{3})+,\\d{2}(?!\\d)|\\d[\\d,.']*\\d|\\d)";
    private static final Pattern MONEY = p("(?<![\\p{L}\\d])(" + CUR + ")\\s*:?\\s*" + NUM + "|(?<![\\d.,*x])" + NUM + "\\s?(" + CUR + ")(?!\\p{L})");
    /** "EMI 5 of 24". With a slash it could be a date, so then it needs a word such as "no." or a total above 12. */
    private static final Pattern PART = p("(?:\\bemis?|instal?lments?|قسط|القسط)\\s*(no\\.?|number|num|#|رقم)?\\s*[:(]?\\s*(\\d{1,3})\\s*(/|of|out of|من)\\s*(\\d{1,3})(?![\\d/.,-])");
    private static final Pattern LEFT = p("(?:remaining|pending|balance|outstanding|no\\.? of remaining) (?:no\\.? of )?(?:emis?|instal?lments?|tenure|tenor)\\s*(?:is|are|:|-)?\\s*(\\d{1,3})(?![\\d.,/])|\\b(\\d{1,3}) (?:more )?(?:emis?|instal?lments?) (?:are )?(?:remaining|pending|left|to go)|الأقساط المتبقية\\s*:?\\s*(\\d{1,3})(?![\\d.,/])");
    private static final Pattern CARD = p("\\bcards?\\b|بطاقة|\\blimit\\b|\\blmt\\b");
    private static final Pattern BALANCE = p("(?<!minimum |min )(?:\\bbal(?:ance)?\\b|الرصيد|رصيد(?:ك)?)(?! transfer| due)([^\\d\\n₹$]{0,24}?"
            + "(?:(?:a/c|\\bac|acct|account|card|wallet|حساب|محفظة|بطاقة)[^\\d\\n₹$]{0,12}\\d{2,}[^\\d\\n₹$]{0,16}?)?)(?:(" + CUR + ")\\s*:?\\s*" + NUM + "|(?<![x*\\d])" + NUM + "\\s?(" + CUR + ")?(?![\\d/-]))");
    /** Offers, limits, top-ups and phone credit also say "balance". These words before it, between it and the number, or after the number give them away. */
    private static final Pattern OFFER_BEFORE = p("(?:\\b(?:win|get|earn|enjoy|recharge|top[- ]?up|reload|refill|maintain|keep|loyalty|rewards?|points|data|internet|bonus|outstanding|loan|principal|unpaid)\\b|شحن|اربح|احصل|نقاط)[^.,،;:!\\n\\d]{0,20}$");
    private static final Pattern OFFER_BETWEEN = p("credited|limit|recharge|top(?:ped)?[- ]?up|\\badded|increased|up ?to|at least|less than|below|above|under|exceed|\\bmax|required|bonus|reward|points|\\bdata\\b|internet|minutes|حتى|أقل|أكثر|أعلى|[إا]ضاف|بمبلغ|شحن|الأدنى|الأقصى|نقاط|بيانات|[إا]نترنت");
    private static final Pattern OTHER_UNIT = p("^\\s*(?:(?:[kmgt]b|min(?:ute)?s?|sms|points?|pts|miles|days?|units?)\\b|%|٪|ميجا|جيجا|قيقا|دقيق|دقائق|رسال|رسائل|نقط|نقاط|يوم|أيام)");
    /** What a payment in another currency cost in the account's own: "16.25USD(60.96 SAR)". */
    private static final Pattern SETTLED = p("^\\s*\\(\\s*(?:(" + CUR + ")\\s*:?\\s*" + NUM + "|" + NUM + "\\s?(" + CUR + "))\\s*\\)");
    private static final Pattern BARE = p("(?:debited|credited|deducted)\\s+(?:by|with|for)\\s+" + NUM + "(?![\\d/-])");
    private static final Pattern NOT_AMOUNT = p("(?:\\bbal(?:ance)?|limit|\\blmt|\\bfees?|\\bvat|\\bmin(?:imum)?|charges|رصيد|رسوم|ضريبة|الحد|المتبقي|remaining|outstanding|\\bo/s)[^\\d\\n]{0,24}$");
    private static final Pattern LABEL = p("(?:\\bamount|\\bamt|مبلغ|بمبلغ|القيمة|total due|total amt due|total amount due)\\s*(?:of|is)?\\s*:?\\s*$");

    private static final Pattern ACCOUNT = p("(?:a/c|ac|acct|account|card|loan|by|from|بطاقة|حساب|الحساب|من)\\.?\\s*(?:no\\.?|number|ending|ending with|ending in|a/c)?\\s*:?\\s*[x*.]*\\s*(\\d{3,6})(?![\\d/:-])");
    private static final Pattern MASKED = p("[x*]{1,}(\\d{3,6})(?!\\d)");
    /** Messages with a line for each fact say which number is the card's, and which account the money left or reached. */
    private static final String KIND = "(?:mada|مدى|visa|فيزا|master ?card|ماستر\\p{L}*|amex|debit|credit)", DIGITS = "\\s*:?\\s*[x*]*(\\d{3,})[x*]*\\s*(?:;[^\\n]*)?$";
    private static final Pattern CARD_LINE = p("(?m)^\\s*(?:by|card|via|بطاقة|البطاقة|عبر)\\s*:?\\s*(?:" + KIND + "[^\\d\\n]{0,12})?[x*]*(\\d{4})(?!\\d)[^\\n]*$");
    private static final Pattern FROM_LINE = p("(?m)^\\s*(?:from|من)" + DIGITS), TO_LINE = p("(?m)^\\s*(?:to|الى|إلى|لـ|ل)" + DIGITS);
    private static final Pattern DEBIT_CARD = p("\\bmada\\b|مدى|\\bdebit card|\\batm\\b|صراف"), CREDIT_CARD = p("\\bvisa\\b|فيزا|master ?card|ماستر|\\bamex\\b|credit card|ائتمان|\\blimit\\b|\\blmt\\b");
    private static final Pattern REF = p("(?:upi|ref(?:erence)?|rrn|utr|imps|neft|txn)(?:\\s*(?:ref|no|id|number)?\\.?){0,2}\\s*[:/#-]?\\s*(\\d{9,16})");

    private static final String END = "(?=\\s+(?:credited|on|ref|refno|upi|via|for|from|dated|with|and|towards|using|in)\\b|\\s+(?:في|بتاريخ|مبلغ)|\\s*[.;,(\\n]|\\s*-\\s*(?:ref|upi)|\\s*$)";
    private static final Pattern VPA = p("\\bvpa\\s+([\\w.-]+@\\w+)(?:\\s*\\(?([a-z][a-z .&]+?)\\)?(?=\\s+on\\b|\\s*[(.]|\\s*$))?");
    private static final Pattern ICICI = p(";\\s*([^;]{2,40}?)\\s+credited");
    private static final Pattern OUT_LABEL = p("(?m)^\\s*(?:at|to|merchant|beneficiary|biller|لدى|إلى|الى|المستفيد|المفوتر)\\s*:\\s*([^\\n]*\\p{L}[^\\n]*)$");
    /** "لـPANDA" and "لـ4186;NAME", as Al Rajhi writes who was paid, and "من4567;NAME" for who paid. */
    private static final Pattern OUT_SHORT = p("(?m)^\\s*ل\\s+(?:[x*\\d]+\\s*;)?\\s*([^\\n]*\\p{L}[^\\n]*)$"), IN_SHORT = p("(?m)^\\s*من\\s*[x*\\d]+\\s*;\\s*([^\\n]*\\p{L}[^\\n]*)$");
    private static final Pattern IN_LABEL = p("(?m)^\\s*(?:from|sender|by|من|المرسل|المحول)\\s*:\\s*([^\\n]*\\p{L}[^\\n]*)$");
    private static final Pattern OUT = p("(?:\\btrf to|\\btransfer to|\\b(?:transaction|payment|purchase) with|\\bat|\\bto|\\btowards|لدى|إلى|الى)\\s*:?\\s+(?!(?:your|a/c|ac|acct|account|vpa|block|know|be|pay)\\b)([\\p{L}\\d][^\\n]{1,60}?)" + END);
    private static final Pattern IN = p("(?:\\btransfer from|\\bfrom|\\bby|من)\\s*:?\\s+(?!(?:your|a/c|ac|acct|account|vpa|rs|inr|sar|neft|imps|upi)\\b)([\\p{L}][^\\n]{1,60}?)" + END);
    private static final Pattern NEFT_NAME = p("(?:neft|rtgs|imps)[^\\n]*?[-/ ]([a-z][a-z .&]{3,40}?)(?=[-/.,\\n]|\\s+(?:on|ref|avl|sal)\\b|$)");
    private static final Pattern LENDER = p("\\b((?:[a-z&]+ )?(?:finance|finserv|fincorp|housing finance|capital))\\b");
    private static final Pattern LOAN_KIND = p("\\b(home|housing|car|auto|vehicle|personal|education|gold|two[- ]wheeler|bike|consumer durable) loan");

    public static Entry parse(Message msg) { return parse(msg, ""); }

    /** Home is the person's own currency. It settles signs that several countries share, such as $ and Rs. */
    public static Entry parse(Message msg, String home) {
        Entry e = read(msg, home);
        // A phone company's bill is worth a reminder. Its thanks for a payment and its credit aren't the person's money.
        if (e != null && Names.isPhoneCompany(msg.sender)) {
            if (!e.isDue()) return null;
            e.balance = -1;
        }
        if (e != null) numbers(e, digits(msg.body));
        return e;
    }

    /** Tells the person's own account from their card and from the other side of a transfer. */
    private static void numbers(Entry e, String text) {
        Matcher card = CARD_LINE.matcher(text), from = FROM_LINE.matcher(text), to = TO_LINE.matcher(text);
        boolean hasCard = card.find(), hasFrom = from.find(), hasTo = to.find();
        String about = hasCard ? card.group() : text;
        if (hasCard || hasFrom || hasTo) {
            Matcher own = e.flow > 0 ? hasTo ? to : null : hasFrom ? from : null;
            if (hasCard) e.cardNumber = card.group(1);
            e.card = own == null && hasCard;
            e.account = own != null ? last4(own.group(1)) : e.cardNumber;
        } else if (e.card) e.cardNumber = e.account;
        if (e.cardNumber.isEmpty() && !e.card) return;
        e.debitCard = has(DEBIT_CARD, about) || !has(CREDIT_CARD, about) && has(ATM, text);
        e.creditCard = !e.debitCard && has(CREDIT_CARD, about);
    }

    private static Entry read(Message msg, String home) {
        String sender = msg.sender.trim();
        if (has(PHONE, sender) || has(PROMO_SENDER, sender)) return null;
        String body = digits(msg.body).trim();
        String text = WARNING.matcher(body).replaceAll(" ");
        if (has(OTP, text) || has(REQUEST, text)) return null;
        text = CONVERT.matcher(text).replaceAll(" ");

        Entry e = new Entry();
        e.id = msg.id();
        e.time = msg.time;
        e.sender = sender;
        e.body = msg.body.trim();
        e.bank = Names.bank(sender, body);
        // An Indian bank's Rs is INR wherever the person lives now.
        if (Names.isIndian(e.bank)) home = "INR";
        if (!amount(text, e, home)) return null;
        e.account = account(text);
        e.balance = balance(text, e.currency, home);
        e.card = has(CARD, text);
        if (has(PROMO, text) && e.account.isEmpty()) return null;
        Matcher ref = REF.matcher(text);
        if (ref.find()) e.ref = ref.group(1);

        String past = WILL.matcher(text).replaceAll(" ");
        int debit = at(DEBIT, past), credit = at(CREDIT, past);
        boolean emi = has(EMI, text) || (debit >= 0 && has(LENDER_DEBIT, text));
        boolean overdue = has(OVERDUE, text), failed = has(FAILED, text);

        if (emi && (overdue || failed)) return due(e, Type.EMI_DUE, text, true, home);
        if (failed) return null;
        if (emi && has(LENDER_THANKS, past)) return emiPaid(e, text, 0);
        if (has(FUTURE, text) && debit < 0 && (credit < 0 || !e.account.isEmpty() && has(BILL, text) && !past.matches("(?is).*\\bcredited\\b.*"))) {
            if (emi) return due(e, Type.EMI_DUE, text, false, home);
            return has(BILL, text) ? due(e, Type.BILL_DUE, text, overdue, home) : null;
        }
        if (debit >= 0 || credit >= 0) e.flow = debit < 0 || credit >= 0 && credit < debit ? 1 : -1;
        if (has(CARD_PAYMENT, past)) return done(e, Type.TRANSFER, "Card bill payment", "Transfer");
        if (debit < 0 && credit < 0) return null;
        if (has(OWN, past)) return done(e, Type.TRANSFER, "Own account", "Transfer");
        boolean refund = has(REFUND, past);
        boolean in = refund || debit < 0 || (credit >= 0 && credit < debit);
        e.flow = in ? 1 : -1;
        if (in) {
            if (refund) return done(e, Type.REFUND, inParty(text), "Refund");
            if (has(SALARY, past)) return done(e, Type.SALARY, inParty(text), "Salary");
            if (emi) return done(e, Type.TRANSFER, "Loan received", "Transfer");
            return done(e, Type.INCOME, inParty(text), "Money received");
        }
        if (emi) return emiPaid(e, text, -1);
        String party = outParty(text);
        boolean atm = has(ATM, past);
        return done(e, Type.EXPENSE, atm ? "Cash withdrawal" : party, atm ? "Cash" : Names.category(party, text));
    }

    private static Entry done(Entry e, Type type, String party, String category) {
        e.type = type;
        e.party = !party.isEmpty() ? party : e.bank;
        e.category = category;
        return e;
    }

    /** Reads how many EMIs are left after this one. */
    private static int left(String text) {
        Matcher m = PART.matcher(text);
        while (m.find()) {
            int n = Integer.parseInt(m.group(2)), all = Integer.parseInt(m.group(4));
            if (n >= 1 && n <= all && all <= 480 && (!m.group(3).equals("/") || m.group(1) != null || all > 12)) return all - n;
        }
        m = LEFT.matcher(text);
        return m.find() ? Integer.parseInt(m.group(1) != null ? m.group(1) : m.group(2) != null ? m.group(2) : m.group(3)) : -1;
    }

    private static Entry emiPaid(Entry e, String text, int flow) { e.left = left(text); e.flow = flow; return done(e, Type.EMI_PAID, loanName(text, e.bank), "EMI"); }

    private static Entry due(Entry e, Type type, String text, boolean overdue, String home) {
        boolean monthFirst = home.equals("USD");
        String t = text.toLowerCase(Locale.ROOT);
        Matcher m = p("\\bdue\\b|\\bon\\b|pay by|استحقاق|مستحق|بتاريخ").matcher(t);
        while (m.find() && e.dueDate == 0) e.dueDate = Dates.first(t.substring(m.start(), Math.min(t.length(), m.start() + 45)), e.time, monthFirst);
        if (e.dueDate == 0) e.dueDate = Dates.first(t, e.time, monthFirst);
        e.overdue = overdue;
        if (type == Type.EMI_DUE) e.left = left(text);
        boolean loan = type == Type.EMI_DUE;
        String name = loan ? loanName(text, e.bank) : has(p("card|بطاقة"), text) ? (e.bank + " card").trim() : e.bank;
        return done(e, type, name, loan ? "EMI" : "Bill");
    }

    private static String loanName(String text, String bank) {
        Matcher m = LENDER.matcher(text);
        if (m.find()) {
            String s = m.group(1).replaceFirst("(?i)^(?:your|of|for|to|by|d|ach|nach|towards|from|dear) ", "");
            if (s.contains(" ")) return Names.tidy(s);
        }
        m = LOAN_KIND.matcher(text);
        String kind = m.find() ? Names.tidy(m.group(1)) + " loan" : "";
        if (!kind.isEmpty()) return bank.isEmpty() ? kind : bank + " " + kind.toLowerCase(Locale.ROOT);
        return bank.isEmpty() ? "Loan" : bank + " loan";
    }

    /** The account balance, when the message gives one in the payment's own currency. A card's credit limit isn't one. */
    private static long balance(String text, String currency, String home) {
        Matcher m = BALANCE.matcher(text);
        while (m.find()) {
            if (has(OFFER_BEFORE, text.substring(Math.max(0, m.start() - 40), m.start())) || has(OFFER_BETWEEN, m.group(1)) || has(OTHER_UNIT, text.substring(m.end()))) continue;
            String num = m.group(3) != null ? m.group(3) : m.group(4), cur = m.group(2) != null ? m.group(2) : m.group(5);
            if (cur == null || Currencies.code(cur, home).equals(currency)) return Currencies.thousandths(num, currency);
        }
        return -1;
    }

    private static boolean amount(String text, Entry e, String home) {
        Matcher m = MONEY.matcher(text);
        String num = null;
        while (m.find()) {
            boolean prefix = m.group(1) != null;
            String before = text.substring(Math.max(0, m.start() - 36), m.start());
            if (has(NOT_AMOUNT, before)) continue;
            String cur = Currencies.code(prefix ? m.group(1) : m.group(4), home);
            if (cur.isEmpty()) continue;
            boolean labelled = has(LABEL, before);
            if (num == null || labelled) {
                num = prefix ? m.group(2) : m.group(3);
                e.currency = cur;
                Matcher own = SETTLED.matcher(text.substring(m.end()));
                String settled = own.find() ? Currencies.code(own.group(1) != null ? own.group(1) : own.group(4), home) : "";
                if (!settled.isEmpty()) {
                    num = own.group(2) != null ? own.group(2) : own.group(3);
                    e.currency = settled;
                }
            }
            if (labelled) break;
        }
        if (num == null) {
            // Some banks leave the currency out, such as SBI in its UPI alerts.
            m = BARE.matcher(text);
            if (!m.find()) return false;
            num = m.group(1);
            e.currency = home.isEmpty() ? "INR" : home;
        }
        e.amount = Currencies.thousandths(num, e.currency);
        return e.amount > 0;
    }

    private static String account(String text) {
        Matcher m = MASKED.matcher(text);
        if (!m.find()) { m = ACCOUNT.matcher(text); if (!m.find()) return ""; }
        return last4(m.group(1));
    }

    private static String last4(String s) { return s.length() > 4 ? s.substring(s.length() - 4) : s; }

    private static String outParty(String text) {
        Matcher m = VPA.matcher(text);
        if (m.find()) return Names.tidy(m.group(2) != null ? m.group(2) : m.group(1));
        for (Pattern re : new Pattern[] {ICICI, OUT_LABEL, OUT_SHORT, OUT}) {
            m = re.matcher(text);
            if (m.find()) return Names.tidy(m.group(1));
        }
        return "";
    }

    private static String inParty(String text) {
        Matcher m = VPA.matcher(text);
        if (m.find()) return Names.tidy(m.group(2) != null ? m.group(2) : m.group(1));
        for (Pattern re : new Pattern[] {IN_LABEL, IN_SHORT, IN, NEFT_NAME}) {
            m = re.matcher(text);
            if (m.find()) return Names.tidy(m.group(1));
        }
        return "";
    }

    private static int at(Pattern re, String s) { Matcher m = re.matcher(s); return m.find() ? m.start() : -1; }

    /** Arabic-Indic digits and separators to ASCII, and invisible direction marks removed. */
    static String digits(String s) {
        StringBuilder b = new StringBuilder(s.length());
        // Arabic messages join a letter to a name or an amount with a long stroke: "بـSAR 20". Inside a word it is only decoration.
        s = s.replaceAll("(?<=[ء-غف-ي]{2})ـ+(?=[ء-غف-ي])", "").replace('ـ', ' ');
        for (char c : s.toCharArray()) {
            if (c >= '\u0660' && c <= '\u0669') b.append((char) (c - '\u0660' + '0'));
            else if (c == '\u066b') b.append('.');
            else if (c == '\u066c') b.append(',');
            else if (c == '\u00a0' || c == '\u202f') b.append(' ');
            else if (c >= '\u200e' && c <= '\u200f' || c >= '\u202a' && c <= '\u202e' || c >= '\u2066' && c <= '\u2069' || c == '\r') continue;
            else b.append(c);
        }
        return b.toString();
    }
}
