package app.moneyinbox.core;

import app.moneyinbox.core.Entry.Type;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** Every entry from a set of messages, without repeats, and the payments that are coming up. */
public final class Ledger {
    /** A correction the person made: "type|category". Keys are "id:<entry>" or "party:<name>". */
    public static final String ONE = "id:", ALL = "party:";

    public final List<Entry> entries = new ArrayList<>();
    public final List<Upcoming> upcoming = new ArrayList<>();
    public final List<Account> accounts = new ArrayList<>();

    /** A bank account, with the newest balance that a message gave, and what moved after it. */
    public static final class Account {
        public String bank, number, currency;
        /** -1 when no message says it. AsOf is 0 then. */
        public long balance = -1, asOf;
        /** Money in and out after asOf: time and amount, where money out is below zero. */
        public final List<long[]> moves = new ArrayList<>();
        private boolean onlyCard = true;
        private final List<Entry> seen = new ArrayList<>();
    }

    public static final class Upcoming {
        public String name, currency, account;
        public long amount, lastPaid, due;
        public boolean emi;
        /** Names the loan in what the person tells about it. */
        public String key;
        /** How many EMIs are still to pay, or -1 when no message says it. */
        public int left = -1;
        /** paid: this month's is done. due/overdue: a message said so. expected: worked out from the last payment. */
        public String status;
    }

    public static Ledger build(List<Message> messages, String home, Map<String, String> corrections, long now) {
        Ledger l = new Ledger();
        List<Entry> all = new ArrayList<>();
        for (Message m : messages) {
            Entry e = Parser.parse(m, home);
            if (e != null) all.add(e);
        }
        Collections.sort(all, (a, b) -> Long.compare(a.time, b.time));
        l.findAccounts(all);
        l.addWithoutRepeats(all);
        for (Entry e : l.entries) correct(e, corrections);
        l.findUpcoming(now);
        Collections.reverse(l.entries);
        return l;
    }

    private static void correct(Entry e, Map<String, String> corrections) {
        String c = corrections.get(ONE + e.id);
        if (c == null && !e.isDue()) c = corrections.get(ALL + partyKey(e));
        if (c == null) return;
        String[] parts = c.split("\\|", 2);
        try { e.type = Type.valueOf(parts[0]); } catch (IllegalArgumentException old) { return; }
        if (parts.length > 1) e.category = parts[1];
        e.edited = true;
    }

    /** In and out are kept apart, so that "Ahmed is family" on money sent doesn't change money received. */
    public static String partyKey(Entry e) { return (e.isMoneyIn() ? "in:" : "out:") + e.party.toLowerCase(Locale.ROOT); }

    private void findAccounts(List<Entry> all) {
        for (int i = all.size() - 1; i >= 0; i--) {
            Entry e = all.get(i);
            // A lender's message can hold a loan number, and a reminder moves no money.
            if (e.bank.isEmpty() || e.balance < 0 && (e.flow == 0 || e.account.isEmpty())) continue;
            Account a = accountOf(e);
            if (a == null) {
                a = new Account();
                a.bank = e.bank;
                a.number = e.account;
                a.currency = e.currency;
                accounts.add(a);
            }
            if (e.account.length() > a.number.length()) a.number = e.account;
            a.onlyCard &= e.card;
            if (a.asOf != 0) continue;
            if (e.balance >= 0) { a.balance = e.balance; a.asOf = e.time; } else if (!repeated(a, e)) { a.seen.add(e); a.moves.add(new long[] {e.time, e.flow * e.amount}); }
        }
        // A card that never tells a balance is a credit card, or belongs to an account that is already here.
        accounts.removeIf(a -> a.asOf == 0 && a.onlyCard);
        // A bank that leaves the number out some of the time isn't a second account.
        accounts.removeIf(a -> a.number.isEmpty() && accounts.stream().anyMatch(b -> b != a && b.bank.equals(a.bank) && b.currency.equals(a.currency)));
    }

    private Account accountOf(Entry e) {
        for (Account a : accounts) {
            if (!a.bank.equals(e.bank) || !a.currency.equals(e.currency) || a.number.isEmpty() != e.account.isEmpty()) continue;
            // Banks hide a different number of digits from one message to the next.
            if (a.number.endsWith(e.account) || e.account.endsWith(a.number)) return a;
        }
        return null;
    }

    private static boolean repeated(Account a, Entry e) {
        for (Entry o : a.seen)
            if (o.amount == e.amount && o.flow == e.flow && (!e.ref.isEmpty() && e.ref.equals(o.ref) || e.body.equals(o.body) && Math.abs(o.time - e.time) < 2 * 60_000L)) return true;
        return false;
    }

    /** How many EMIs are still to pay: what the newest message that counts them says, less those paid after it. */
    private static int toPay(List<Entry> loan) {
        int left = -1;
        for (Entry e : loan) {
            if (e.left >= 0) left = e.left + (e.isDue() ? 1 : 0);
            else if (left > 0 && e.type == Type.EMI_PAID) left--;
        }
        return left;
    }

    private void addWithoutRepeats(List<Entry> all) {
        for (Entry e : all) {
            boolean repeat = false;
            for (int i = entries.size() - 1; i >= 0 && !repeat; i--) {
                Entry o = entries.get(i);
                if (e.time - o.time > 3 * Dates.DAY) break;
                if (o.amount != e.amount || !o.currency.equals(e.currency)) continue;
                boolean sameRef = !e.ref.isEmpty() && e.ref.equals(o.ref);
                if (sameRef && (e.isMoneyIn() && o.isMoneyOut() || e.isMoneyOut() && o.isMoneyIn())
                        && e.type != Type.REFUND && o.type != Type.REFUND) {
                    // One payment that left one of the person's accounts and reached another.
                    o.type = Type.TRANSFER;
                    o.category = "Transfer";
                    o.party = "Own account";
                    repeat = true;
                } else if (o.type == e.type) {
                    boolean refsDiffer = !e.ref.isEmpty() && !o.ref.isEmpty() && !sameRef;
                    boolean otherSender = !e.sender.equalsIgnoreCase(o.sender);
                    long gap = e.time - o.time;
                    repeat = sameRef
                            || e.body.equals(o.body) && gap < 2 * 60_000L
                            || !refsDiffer && otherSender && gap < 5 * 60_000L
                            || e.type == Type.EMI_PAID && !refsDiffer && otherSender;
                }
            }
            if (!repeat) entries.add(e);
        }
    }

    private void findUpcoming(long now) {
        long today = Dates.startOfDay(now);
        Map<String, List<Entry>> groups = new HashMap<>();
        List<String> order = new ArrayList<>();
        for (Entry e : entries) {
            if (e.type != Type.EMI_PAID && !e.isDue()) continue;
            // The bank and the lender name a loan differently, so the monthly amount identifies it.
            String key = e.type == Type.BILL_DUE ? "bill:" + e.party + e.account : "emi:" + e.currency + e.amount;
            List<Entry> g = groups.get(key);
            if (g == null) { groups.put(key, g = new ArrayList<>()); order.add(key); }
            g.add(e);
        }
        for (String key : order) {
            Upcoming u = new Upcoming();
            u.emi = key.startsWith("emi:");
            u.key = key;
            if (u.emi) u.left = toPay(groups.get(key));
            if (u.left == 0) continue;
            Entry due = null, paid = null;
            String bankName = "";
            for (Entry e : groups.get(key)) {
                if (e.isDue()) due = e; else paid = e;
                u.amount = e.amount;
                u.currency = e.currency;
                u.account = e.account;
                if (e.party.equals(e.bank + " loan") || e.party.equals("Loan")) bankName = e.party; else u.name = e.party;
            }
            if (u.name == null) u.name = bankName;
            u.lastPaid = paid == null ? 0 : paid.time;
            if (due != null) {
                long day = due.dueDate != 0 ? due.dueDate : Dates.startOfDay(due.time);
                boolean settled = u.emi ? paid != null && paid.time > due.time && paid.time > day - 15 * Dates.DAY : billPaid(due);
                if (!settled && day > today - 45 * Dates.DAY) {
                    u.due = day;
                    // A date that has passed isn't proof of a missed payment; only the bank's word is.
                    u.status = due.overdue ? "overdue" : day < today ? "check" : "due";
                    upcoming.add(u);
                    continue;
                }
            }
            if (!u.emi || paid == null || paid.time < today - 50 * Dates.DAY) continue;
            u.due = Dates.startOfDay(Dates.plusMonths(paid.time, 1));
            u.status = u.due < today ? "check" : "expected";
            upcoming.add(u);
        }
        Collections.sort(upcoming, (a, b) -> Long.compare(a.due, b.due));
    }

    private boolean billPaid(Entry bill) {
        for (Entry e : entries)
            if (e.time > bill.time && e.type == Type.TRANSFER && e.category.equals("Transfer") && e.party.equals("Card bill payment")
                    && e.currency.equals(bill.currency) && e.amount >= bill.amount) return true;
        return false;
    }

    public String toJson() {
        StringBuilder b = new StringBuilder("{\"entries\":[");
        for (Entry e : entries) {
            if (b.charAt(b.length() - 1) == '}') b.append(',');
            b.append("{\"id\":").append(q(e.id)).append(",\"type\":").append(q(e.type.name())).append(",\"cur\":").append(q(e.currency))
             .append(",\"amt\":").append(e.amount).append(",\"time\":").append(e.time).append(",\"party\":").append(q(e.party))
             .append(",\"cat\":").append(q(e.category)).append(",\"bank\":").append(q(e.bank)).append(",\"acct\":").append(q(e.account))
             .append(",\"due\":").append(e.dueDate).append(",\"edited\":").append(e.edited).append(",\"key\":").append(q(partyKey(e)))
             .append(",\"sender\":").append(q(e.sender)).append(",\"body\":").append(q(e.body)).append('}');
        }
        b.append("],\"upcoming\":[");
        for (Upcoming u : upcoming) {
            if (b.charAt(b.length() - 1) == '}') b.append(',');
            b.append("{\"name\":").append(q(u.name)).append(",\"cur\":").append(q(u.currency)).append(",\"amt\":").append(u.amount)
             .append(",\"acct\":").append(q(u.account)).append(",\"due\":").append(u.due).append(",\"last\":").append(u.lastPaid)
             .append(",\"emi\":").append(u.emi).append(",\"key\":").append(q(u.key)).append(",\"left\":").append(u.left).append(",\"status\":").append(q(u.status)).append('}');
        }
        b.append("],\"accounts\":[");
        for (Account a : accounts) {
            if (b.charAt(b.length() - 1) == '}') b.append(',');
            b.append("{\"bank\":").append(q(a.bank)).append(",\"acct\":").append(q(a.number)).append(",\"cur\":").append(q(a.currency))
             .append(",\"bal\":").append(a.balance).append(",\"time\":").append(a.asOf).append(",\"moves\":[");
            for (long[] move : a.moves) b.append(b.charAt(b.length() - 1) == ']' ? "," : "").append('[').append(move[0]).append(',').append(move[1]).append(']');
            b.append("]}");
        }
        return b.append("]}").toString();
    }

    static String q(String s) {
        StringBuilder b = new StringBuilder("\"");
        for (char c : s.toCharArray()) {
            if (c == '"' || c == '\\') b.append('\\').append(c);
            else if (c < 0x20 || c == '<' || c == '\u2028' || c == '\u2029') b.append(String.format(Locale.ROOT, "\\u%04x", (int) c));
            else b.append(c);
        }
        return b.append('"').toString();
    }
}
