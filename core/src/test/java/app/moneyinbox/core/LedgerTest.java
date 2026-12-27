package app.moneyinbox.core;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import app.moneyinbox.core.Entry.Type;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.Test;

public class LedgerTest {
    private static final long NOW = Dates.day(2026, 12, 20) + 36_000_000L;
    private static final long MIN = 60_000L;

    private static Message at(int month, int day, String sender, String body) { return new Message(sender, body, Dates.day(2026, month, day) + 36_000_000L); }
    private static Ledger build(Message... m) { return Ledger.build(Arrays.asList(m), "", Collections.<String, String>emptyMap(), NOW); }

    @Test public void bankAndLenderTellingOfOneEmiCountOnce() {
        Ledger l = build(at(12, 5, "HDFCBK", "INR 8,450.00 debited from HDFC Bank XX1234 on 05-DEC-26. Info: ACH D- BAJAJ FINANCE LTD"),
                at(12, 6, "BAJAJF", "We have received your EMI payment of Rs.8450 for loan 7712"));
        assertEquals(1, l.entries.size());
        assertEquals("Bajaj Finance", l.upcoming.get(0).name);
        assertEquals("expected", l.upcoming.get(0).status);
        assertEquals(Dates.day(2027, 1, 5), l.upcoming.get(0).due);
    }

    @Test public void twoEqualPurchasesFromOneBankBothCount() {
        long t = NOW - 60 * MIN;
        Ledger l = build(new Message("RajhiBank", "PoS Purchase\nAmount:SR 5\nAt:COFFEE\n10:00", t), new Message("RajhiBank", "PoS Purchase\nAmount:SR 5\nAt:COFFEE\n10:03", t + 3 * MIN));
        assertEquals(2, l.entries.size());
    }

    @Test public void moneyMovedBetweenOwnAccountsIsNotSpending() {
        Ledger l = build(new Message("HDFCBK", "Rs.900 debited from A/c XX1234 to VPA me@sbi on 20-12-26 UPI Ref 634512345678", NOW - 9 * MIN),
                new Message("SBIUPI", "Your A/c X9876 credited by Rs.900 on 20Dec26 transfer from ME Ref No 634512345678", NOW - 8 * MIN));
        assertEquals(1, l.entries.size());
        assertEquals(Type.TRANSFER, l.entries.get(0).type);
    }

    @Test public void dueThenPaid() {
        Message due = at(12, 10, "BAJAJF", "Bajaj Finance EMI of Rs.8,450 for loan 7712 is due on 25-12-2026");
        assertEquals("due", build(due).upcoming.get(0).status);
        Ledger paid = build(due, at(12, 18, "HDFCBK", "INR 8,450.00 debited from XX1234. ACH D- BAJAJ FINANCE LTD"));
        assertEquals("expected", paid.upcoming.get(0).status);
        assertEquals(Dates.day(2027, 1, 18), paid.upcoming.get(0).due);
    }

    @Test public void newestBalanceOfEachAccountIsShown() {
        Ledger l = build(at(12, 1, "HDFCBK", "Rs.10 debited from A/c XX1234 to VPA a@b. Avl bal Rs.900"), at(12, 9, "HDFCBK", "Rs.20 debited from A/c XX1234 to VPA c@d. Avl bal Rs.880"),
                at(12, 3, "RajhiBank", "PoS Purchase\nFrom:4471\nAmount:SR 24\nAt:CAFE\nBalance:SR 50"));
        assertEquals(2, l.accounts.size());
        assertEquals(880000, l.accounts.get(0).balance);
    }

    @Test public void balanceFollowsPaymentsThatDoNotGiveOne() {
        Ledger l = build(at(12, 1, "HDFCBK", "Rs.10 debited from A/c XX1234 to VPA a@b. Avl bal Rs.900"), at(12, 3, "HDFCBK", "Rs.200 debited from A/c XX1234 to VPA c@d Ref No 634512345678"),
                at(12, 3, "HDFCBK", "Rs.200 debited from A/c X234 to VPA c@d UPI Ref 634512345678"), at(12, 4, "HDFCBK", "Rs.50 credited to A/c XX1234 from VPA e@f"));
        assertEquals(1, l.accounts.size());
        assertEquals(900000, l.accounts.get(0).balance);
        assertEquals(-150000, l.accounts.get(0).moves.stream().mapToLong(m -> m[1]).sum());
    }

    @Test public void accountWithoutABalanceIsKeptButACreditCardIsNot() {
        Ledger l = build(at(12, 1, "SBIUPI", "Rs.10 debited from A/c XX9876 to VPA a@b"), at(12, 2, "SBICRD", "Rs.500 spent on your SBI Credit Card ending 3321 at AMAZON"));
        assertEquals(1, l.accounts.size());
        assertEquals("9876", l.accounts.get(0).number);
        assertEquals(-1, l.accounts.get(0).balance);
    }

    @Test public void monthsLeftComeFromTheMessage() {
        String[][] texts = {{"EMI 5 of 24 of Rs.8450 debited from A/c XX1234 for your loan", "19"}, {"EMI no. 5/12 of Rs.8450 debited from A/c XX1234", "7"}, {"EMI (5/24) Rs.8450 debited from A/c XX1234", "19"},
                {"Rs.8450 debited from A/c XX1234 towards loan EMI. Remaining EMIs: 11", "11"}, {"Rs.8450 debited from A/c XX1234 towards loan EMI. 11 instalments left", "11"},
                {"EMI of Rs.8450 debited from A/c XX1234 on 05/12", "-1"}, {"EMI 05/12 Rs.8450 debited from A/c XX1234", "-1"}};
        for (String[] t : texts) {
            Ledger l = build(at(12, 5, "HDFCBK", t[0]));
            assertEquals(t[0], 1, l.upcoming.size());
            assertEquals(t[0], Integer.parseInt(t[1]), l.upcoming.get(0).left);
        }
        // One more was paid after the message that counted them.
        assertEquals(18, build(at(11, 5, "HDFCBK", texts[0][0]), at(12, 5, "HDFCBK", "Rs.8450 debited from A/c XX1234 towards loan EMI")).upcoming.get(0).left);
        // The one that is due still has to be paid.
        assertEquals(20, build(at(12, 10, "BAJAJF", "Your loan EMI 5 of 24 of Rs.8450 is due on 25-12-2026")).upcoming.get(0).left);
        assertTrue(build(at(12, 5, "HDFCBK", "EMI 24 of 24 of Rs.8450 debited from A/c XX1234 for your loan")).upcoming.isEmpty());
    }

    @Test public void aMadaCardIsPartOfItsAccount() {
        Ledger l = build(at(12, 1, "AlRajhiBank", "Credit Transfer Local\nVia:SNB\nAmount:SAR 5000\nTo:0930\nFrom:ACME COMPANY\nFrom:0203\n26/12/1 09:04"),
                at(12, 2, "AlRajhiBank", "PoS\nBy:4390;mada-Atheer\nAmount:SAR 131\nAt:SASCO Qen\n2/12/26 10:52"),
                at(12, 3, "AlRajhiBank", "شراء\nعبر:4390;مدى-أثير\nبـSAR 20\nلـPANDA\n26/12/3 10:10"),
                at(12, 4, "AlRajhiBank", "Debit Internal Transfer\nFrom:0930\nAmount:SAR 300\nTo:SOME PERSON\nTo:4186\n26-12-4 20:10"),
                at(12, 5, "AlRajhiBank", "ATM Withdrawal\nBy:4390\nAmount:SAR 500\nAt:Olaya"));
        assertEquals(5, l.entries.size());
        assertEquals(1, l.accounts.size());
        assertEquals("0930", l.accounts.get(0).number);
        assertEquals(5000000 - 131000 - 20000 - 300000 - 500000, l.accounts.get(0).moves.stream().mapToLong(m -> m[1]).sum());
        for (Entry e : l.entries) assertEquals("0930", e.account);
    }

    @Test public void aCreditCardLimitIsNotABalance() {
        Ledger l = build(at(12, 1, "AlRajhiBank", "Debit Transfer Local\nBank:SNB\nFrom:0930\nAmount:SAR 1400\nTo:SOME PERSON\nTo:5308\n26-12-1 10:53"),
                at(12, 2, "AlRajhiBank", "Online Purchase\nBy:5916 ;Visa\nAmount:56.35 SAR\nAt:Amazon SA\nBalance:2270.94 SAR\nDate:02-12-2026 23:04"));
        assertEquals(2, l.entries.size());
        assertEquals(1, l.accounts.size());
        assertEquals("0930", l.accounts.get(0).number);
        assertEquals(1, l.accounts.get(0).moves.size());
    }

    @Test public void cardsAloneStillShowOneAccount() {
        Ledger l = build(at(11, 1, "AlRajhiBank", "PoS\nBy:1111;mada\nAmount:SAR 10\nAt:CAFE"), at(12, 2, "AlRajhiBank", "PoS\nBy:4390;mada\nAmount:SAR 131\nAt:SASCO"),
                at(12, 3, "AlRajhiBank", "Online Purchase\nCard:4390 ;mada\nAmount:USD 30\nAt:SHOP"));
        assertEquals(1, l.accounts.size());
        assertEquals("4390", l.accounts.get(0).number);
    }

    @Test public void twoRealAccountsStayApart() {
        Ledger l = build(at(12, 1, "AlRajhiBank", "Bill Payment\nFrom:4268\nAmount:SAR 443\nService:SAUDI ELECTRIC COMPANY"), at(12, 2, "AlRajhiBank", "Deposit:Saving Account Monthly Profit\nAmount:SAR 92.80\nTo:0930"),
                at(12, 3, "AlRajhiBank", "شراء انترنت\nبطاقة:1234;مدى\nمن:4268\nمبلغ:SAR 49.45\nلدى:Tawuniya"), at(12, 4, "AlRajhiBank", "PoS\nBy:1234;mada\nAmount:SAR 10\nAt:CAFE"));
        assertEquals(2, l.accounts.size());
        for (Ledger.Account a : l.accounts) assertEquals(a.number, a.number.equals("4268") ? 3 : 1, a.moves.size());
    }

    @Test public void moneyPutIntoAWalletIsNotSpent() {
        Ledger l = build(at(12, 1, "AlRajhiBank", "Online Purchase\nBy:4390;mada\nFrom:0930\nAmount:SAR 200\nAt:Barq"), at(12, 1, "Barq", "Received 200 SAR"),
                at(12, 2, "Barq", "شراء\nلدى HUNGERSTATION\nفيزا63.82 SAR\nرصيد 136.18\n2026-12-02 21:10"));
        assertEquals(2, l.accounts.size());
        assertEquals("barq", l.accounts.get(0).bank);
        assertEquals(136180, l.accounts.get(0).balance);
        assertEquals(63820, l.entries.stream().filter(e -> e.type == Type.EXPENSE).mapToLong(e -> e.amount).sum());
        assertEquals(0, l.entries.stream().filter(Entry::isMoneyIn).count());
    }

    @Test public void aShopIsNotABank() {
        assertEquals(0, build(at(12, 2, "SomeShop", "Purchase of SAR 40.00 from account 7712 was debited")).accounts.size());
        assertEquals(1, build(at(12, 2, "NewCoopBank", "Purchase of SAR 40.00 from account 7712 was debited"), at(12, 3, "NewCoopBank", "Purchase of SAR 15.00 from account 7712 was debited")).accounts.size());
    }

    @Test public void finishedLoanDropsOff() {
        assertTrue(build(at(9, 5, "HDFCBK", "INR 8,450.00 debited from XX1234. ACH D- BAJAJ FINANCE LTD")).upcoming.isEmpty());
    }

    @Test public void cardBillClearsWhenPaid() {
        Message bill = at(12, 12, "SBICRD", "Your SBI Card XX3321 statement: Total due Rs.4,310.00, due on 25-12-2026");
        assertEquals(1, build(bill).upcoming.size());
        assertTrue(build(bill, at(12, 14, "HDFCBK", "Payment of Rs.4310.00 towards your SBI credit card debited from A/c XX8890")).upcoming.isEmpty());
    }

    @Test public void correctionsApplyToOneOrToEveryMessageFromSomeone() {
        Message a = at(11, 1, "SBI", "Your A/c X1 credited by Rs.30000 on 1Nov26 transfer from ACME LTD Ref No 634512345678");
        Message b = at(12, 1, "SBI", "Your A/c X1 credited by Rs.30000 on 1Dec26 transfer from ACME LTD Ref No 634512345999");
        Map<String, String> fix = new HashMap<>();
        fix.put(Ledger.ONE + a.id(), "SALARY|Salary");
        Ledger one = Ledger.build(Arrays.asList(a, b), "", fix, NOW);
        assertEquals(Type.INCOME, one.entries.get(0).type);
        assertEquals(Type.SALARY, one.entries.get(1).type);
        fix.clear();
        fix.put(Ledger.ALL + "in:acme ltd", "SALARY|Salary");
        for (Entry e : Ledger.build(Arrays.asList(a, b), "", fix, NOW).entries) assertEquals(Type.SALARY, e.type);
    }

    @Test public void pastedMessagesKeepTheirOwnDates() {
        List<Message> m = Message.split("Rs.500 debited from A/c XX1 to VPA a@b on 14-12-26\n \nEMI of Rs.900 for your loan is due on 25-12-2026", "", NOW);
        assertEquals(2, m.size());
        assertEquals(Dates.day(2026, 12, 14) + 12 * 60 * MIN, m.get(0).time);
        assertEquals(NOW, m.get(1).time);
    }

    @Test public void everySampleIsReadInEveryCurrency() {
        for (String code : Currencies.CODES) {
            List<Message> samples = Samples.messages(NOW, code);
            for (Message m : samples) {
                Entry e = Parser.parse(m, code);
                assertTrue(code + " not read: " + m.body, e != null);
                assertEquals(m.body, code, e.currency);
            }
            Ledger l = Ledger.build(samples, code, Collections.<String, String>emptyMap(), NOW);
            assertEquals(code, 2, l.accounts.size());
            assertEquals(code, 2, l.upcoming.stream().filter(u -> u.emi).count());
        }
    }

    private static long balance(String text) {
        Entry e = Parser.parse(at(12, 5, "MobilyPay", text), "SAR");
        return e == null ? -1 : e.balance;
    }

    @Test public void offersLimitsAndDataAreNotABalance() {
        for (String s : new String[] {"You received SAR 50. Win a balance of up to SAR 500 this week", "You paid SAR 115. Your remaining balance: 500 MB", "تم سداد الفاتورة 115 ريال. رصيدك 500 دقيقة",
                "Wallet balance limit is SAR 500. You paid SAR 20", "You paid SAR 20. Recharge your balance with SAR 500", "You paid SAR 20. Your balance is below SAR 500", "You paid SAR 20. Outstanding balance SAR 500",
                "تم دفع 20 ريال. اشحن رصيدك ب 500 ريال", "You paid SAR 20. Points balance: 500", "You paid SAR 20. Balance: 500 points"}) assertEquals(s, -1, balance(s));
    }

    @Test public void realBalancesAreStillRead() {
        for (String s : new String[] {"Transfer of SAR 20 sent. Balance: SAR 480", "Purchase SAR 20. Avl Bal after txn SAR 480", "SAR 20 debited. Available balance in your a/c XX12 is SAR 480", "SAR 20 debited. Bal in account 4712: SAR 480",
                "تم دفع 20 ريال. رصيدك 480 ريال", "تم إيداع 100 ريال لشحن المحفظة، الرصيد: 480 ريال", "Wallet credited with SAR 100. Balance: 480.00 SAR"}) assertEquals(s, 480_000, balance(s));
    }

    @Test public void aPhoneCompanyIsNotABank() {
        Ledger l = build(at(12, 5, "Mobily", "Payment of SAR 115 received via Mobily Pay. Your balance is SAR 500"), at(12, 6, "Mobily", "تم شحن 50 ريال. رصيدك 500 ريال"), at(12, 7, "stc", "You paid SAR 20 with stc pay. Balance SAR 500"));
        assertTrue(l.accounts.isEmpty());
        assertTrue(l.entries.isEmpty());
        assertEquals(1, build(at(12, 5, "Mobily", "Your bill of SAR 115 is due on 25-12-2026")).upcoming.size());
    }

    @Test public void aBalanceKeepsTheMessageItCameFrom() {
        String said = "Transfer of SAR 20 sent from wallet. Balance: SAR 480";
        assertEquals(said, build(at(12, 5, "MobilyPay", said)).accounts.get(0).said);
        assertEquals("Mobily Pay", build(at(12, 5, "MobilyPay", said)).accounts.get(0).bank);
    }
}
