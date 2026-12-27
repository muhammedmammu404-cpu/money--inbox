package app.moneyinbox.core;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;

import app.moneyinbox.core.Entry.Type;
import org.junit.Test;

public class ParserTest {
    private static final long NOW = Dates.day(2026, 12, 20) + 36_000_000L;

    private static Entry parse(String sender, String body) { return Parser.parse(new Message(sender, body, NOW)); }

    private static Entry check(String body, Type type, String cur, double amount, String party) {
        Entry e = parse("", body);
        assertNotNull("not read: " + body, e);
        assertEquals(body, type, e.type);
        assertEquals(body, cur, e.currency);
        assertEquals(body, Math.round(amount * 1000), e.amount);
        if (party != null) assertEquals(body, party, e.party);
        return e;
    }

    private static void skip(String body) { Entry e = parse("", body); assertNull(body + " -> " + (e == null ? "" : e.type), e); }

    @Test public void indianSpending() {
        assertEquals("Food", check("Sent Rs.250.00\nFrom HDFC Bank A/C *1234\nTo SWIGGY\nOn 14/12/26\nRef 634512345678\nNot You? Call 18002586161", Type.EXPENSE, "INR", 250, "Swiggy").category);
        Entry sbi = check("Dear UPI user A/C X1234 debited by 250.0 on date 14Dec26 trf to RAMESH STORE Refno 634512345678. If not u? call 1800111109. -SBI", Type.EXPENSE, "INR", 250, "Ramesh Store");
        assertEquals("1234", sbi.account);
        assertEquals("634512345678", sbi.ref);
        check("ICICI Bank Acct XX123 debited for Rs 420.00 on 14-Dec-26; ZOMATO credited. UPI:634512345678. Call 18002662 for dispute.", Type.EXPENSE, "INR", 420, "Zomato");
        check("Rs 1,299.50 spent on HDFC Bank Card x1234 at AMAZON on 2026-12-14. Avl limit: Rs 98,000. Not you? Call", Type.EXPENSE, "INR", 1299.5, "Amazon");
        check("Rs.12000 spent on your SBI Credit Card ending 1234 at CROMA on 14/12/26. Convert to EMI: sbicard.com/emi", Type.EXPENSE, "INR", 12000, "Croma");
        assertEquals("Cash", check("Rs.5000 withdrawn from A/c XX1234 at ATM KOCHI on 14-12-26. Avl Bal Rs.12,540", Type.EXPENSE, "INR", 5000, null).category);
        check("Avl Bal Rs.12,540. Rs.99 debited from a/c **1234 to VPA netflix@icici on 14-12-26", Type.EXPENSE, "INR", 99, "netflix@icici");
    }

    @Test public void alRajhiLayouts() {
        check("PoS\nBy:4390;mada-Atheer\nAmount:SAR 131\nAt:SASCO Qen\n26/1/26 10:52", Type.EXPENSE, "SAR", 131, "SASCO Qen");
        check("Online Purchase\nCard:5916 ;Visa\nAmount:16.25USD(60.96 SAR)\nAt: HARVARD B\nFee &VAT: 1.40 SAR\nTotal due amount:62.36 SAR\nBalance:2973.79 SAR", Type.EXPENSE, "SAR", 60.96, "Harvard B");
        check("شراء إنترنت\nبطاقة:4567;فيزا\nلدى:NETFLIX.COM\nمبلغ:USD 15.99 (SAR 60.25)", Type.EXPENSE, "SAR", 60.25, null);
        check("Reverse Transaction\nBy:5916;Visa-Samsung Pay\nAmount:SAR 40\nAt:CAFE\nBalance:SAR 3383.01", Type.REFUND, "SAR", 40, null);
        check("Debit: Loan Instalment\nInstalment: SAR 7166.67\nFrom: 0930\nRemaining Amount: SAR 358333.50", Type.EMI_PAID, "SAR", 7166.67, null);
        check("حوالة داخلية صادرة\nمن0930\nبـSAR 200\nلـ4186;SOME PERSON", Type.EXPENSE, "SAR", 200, "Some Person");
        check("شراء\nعبر:1234;مدى-أثير\nبـSAR 20\nلـPANDA\n26/1/1 10:10", Type.EXPENSE, "SAR", 20, "Panda");
        check("حوالة داخلية واردة\nبـSAR 1170\nلـ0930\nمن4567;SOME PERSON", Type.INCOME, "SAR", 1170, "Some Person");
        assertEquals("4268", check("Credit Transfer Local\nVia:INMA\nAmount:SAR 5000\nTo:4268\nFrom:SOME PERSON", Type.INCOME, "SAR", 5000, "Some Person").account);
        assertEquals("2210", check("حوالة واردة\nمبلغ:SAR 8,500.00\nمن:***7788\nإلى:***2210", Type.INCOME, "SAR", 8500, null).account);
        skip("Notification : Declined due to insufficient fund\nTransaction : Online Purchase\nCard: 2909\nAmount : SAR 78.35");
    }

    @Test public void indianMoneyIn() {
        check("INR 45,000.00 credited to your A/c No XX1234 on 01/12/26 through NEFT SALARY DEC ACME PVT LTD. Avl Bal INR 51,000", Type.SALARY, "INR", 45000, null);
        check("Received Rs.500.00 in your Kotak Bank AC X1234 from rahul@okaxis on 14-12-26. UPI Ref:634512345678", Type.INCOME, "INR", 500, "rahul@okaxis");
        check("Dear Customer, your A/c X1234-credited by Rs.700 on 14Dec26 transfer from ANIL KUMAR Ref No 634512345678 -SBI", Type.INCOME, "INR", 700, "Anil Kumar");
        check("Refund of Rs.399.00 from MYNTRA credited to your card ending 1234 on 14-12-26", Type.REFUND, "INR", 399, null);
        check("Payment of Rs.8,000 received on your HDFC Bank Credit Card ending 1234 on 14-12-26. Thank you", Type.TRANSFER, "INR", 8000, null);
    }

    @Test public void loans() {
        check("UPDATE: INR 8,450.00 debited from HDFC Bank XX1234 on 05-DEC-26. Info: ACH D- BAJAJ FINANCE LTD-7712. Avl bal:INR 31,204.00", Type.EMI_PAID, "INR", 8450, "Bajaj Finance");
        check("Your a/c XX1234 is debited for Rs.15000.00 on 05-12-26 towards Home Loan EMI -ICICI Bank", Type.EMI_PAID, "INR", 15000, "ICICI Bank home loan");
        check("We have received your EMI payment of Rs.8450 for loan 7712. Next EMI is due on 05-01-2027. Bajaj Finance", Type.EMI_PAID, "INR", 8450, null);
        Entry due = check("Dear customer, EMI of Rs.8,450 for your loan ending 7712 is due on 05-01-2027. Maintain balance. Bajaj Finance", Type.EMI_DUE, "INR", 8450, "Bajaj Finance");
        assertEquals(Dates.day(2027, 1, 5), due.dueDate);
        assertEquals(Dates.day(2027, 1, 3), check("Rs 2100 will be debited from your A/c XX12 on 3rd Jan towards EMI", Type.EMI_DUE, "INR", 2100, null).dueDate);
        assertEquals(true, check("Your EMI of Rs 8450 has bounced due to insufficient balance in A/c XX1234", Type.EMI_DUE, "INR", 8450, null).overdue);
        check("Personal loan amount of Rs 200000 credited to your a/c XX1234", Type.TRANSFER, "INR", 200000, null);
    }

    @Test public void bills() {
        Entry e = check("Your SBI Card XX3321 statement is ready. Total due Rs.4,310.00, minimum due Rs.215.00, due on 25-12-2026.", Type.BILL_DUE, "INR", 4310, "SBI card");
        assertEquals(Dates.day(2026, 12, 25), e.dueDate);
        check("ICICI Bank Credit Card XX3321: Min due Rs 215.00, Total due Rs 4,310.00. Pay by 25-Dec-26", Type.BILL_DUE, "INR", 4310, null);
    }

    @Test public void saudiEnglish() {
        Entry e = check("Online Purchase\nBy:1234;mada\nFrom:5678\nAmount:SR 38.50\nAt:Keeta\n14/12/26 17:34", Type.EXPENSE, "SAR", 38.5, "Keeta");
        assertEquals("Food", e.category);
        assertEquals("Travel", check("Online Purchase\nBy:1234;mada\nFrom:5678\nAmount:SAR 27.00\nAt:UBR* PENDING.UBER.COM\nDate:14/12/26 09:23", Type.EXPENSE, "SAR", 27, "Uber").category);
        check("Salary deposit\nAmount: SAR 6500.00\nTo: *4471\nFrom: GULF TRADING CO\n01-12-2026", Type.SALARY, "SAR", 6500, "Gulf Trading Co");
        check("Local Transfer\nAmount: SR 900.00\nTo: ABDULLAH\nFrom: 4471\nOutgoing transfer", Type.EXPENSE, "SAR", 900, "Abdullah");
        check("Incoming transfer\nAmount: SAR 250.00\nFrom: KHALID\nTo: 4471", Type.INCOME, "SAR", 250, "Khalid");
        check("Your loan instalment of SAR 1,150.00 has been debited from account *4471 on 06-12-2026", Type.EMI_PAID, "SAR", 1150, null);
    }

    @Test public void saudiArabic() {
        Entry e = check("شراء عبر نقاط البيع بطاقة: *1122 مبلغ: SAR 57.50 لدى: AL BAIK في: جدة", Type.EXPENSE, "SAR", 57.5, "Al Baik");
        assertEquals("1122", e.account);
        check("إيداع راتب\nمبلغ: 6500.00 ريال\nحساب: *4471\nفي: 01-12-2026", Type.SALARY, "SAR", 6500, null);
        check("حوالة واردة\nمبلغ: ٢٥٠٫٠٠ ر.س\nمن: خالد\nإلى: 4471", Type.INCOME, "SAR", 250, "خالد");
        check("حوالة صادرة\nمبلغ: 900 SAR\nإلى: عبدالله\nمن: 4471", Type.EXPENSE, "SAR", 900, "عبدالله");
        check("تم خصم قسط التمويل بمبلغ 1150.00 ريال من حساب *4471", Type.EMI_PAID, "SAR", 1150, null);
        check("تنبيه: قسط التمويل بمبلغ 1150.00 ريال مستحق بتاريخ 06/01/2027", Type.EMI_DUE, "SAR", 1150, null);
        assertEquals("Cash", check("سحب نقدي\nبطاقة: *1122\nمبلغ: SAR 300.00\nصراف: الدمام", Type.EXPENSE, "SAR", 300, null).category);
    }

    @Test public void otherCurrencies() {
        check("Purchase of AED 120.00 with card ending 1234 at NOON, DUBAI. Avl limit AED 9,000", Type.EXPENSE, "AED", 120, "Noon");
        check("KWD 12.750 spent on card *1234 at SULTAN CENTER on 14/12/2026", Type.EXPENSE, "KWD", 12.75, "Sultan Center");
    }

    @Test public void balances() {
        assertEquals(12540000, parse("", "Avl Bal Rs.12,540. Rs.99 debited from a/c **1234 to VPA netflix@icici").balance);
        assertEquals(31204000, parse("", "INR 8,450.00 debited from HDFC Bank XX1234. Avl bal:INR 31,204.00").balance);
        assertEquals(2861300, parse("", "PoS Purchase\nFrom:4471\nAmount:SR 24\nAt:CAFE\nBalance:SR 2,861.30").balance);
        assertEquals(1500500, parse("", "شراء\nمبلغ: 57 ريال\nلدى: AL BAIK\nالرصيد: 1500.50 ريال").balance);
        assertEquals(-1, parse("", "Rs 99 spent on HDFC Bank Card x1234 at AMAZON. Avl limit: Rs 98,000").balance);
        assertEquals(-1, parse("", "Rs.500 debited from A/c XX1234 to VPA a@b on 14-12-26").balance);
        assertEquals(-1, parse("", "Your SBI Card XX3321: Total due Rs.4,310, due on 25-12-2026. Maintain balance").balance);
    }

    private static Entry at(String home, String sender, String body, Type type, String cur, double amount, String party) {
        Entry e = Parser.parse(new Message(sender, body, NOW), home);
        assertNotNull("not read: " + body, e);
        assertEquals(body, type, e.type);
        assertEquals(body, cur, e.currency);
        assertEquals(body, Math.round(amount * 1000), e.amount);
        if (party != null) assertEquals(body, party, e.party);
        return e;
    }

    @Test public void banksAroundTheWorld() {
        assertEquals("Chase", at("USD", "CHASE", "You made a $45.10 transaction with AMAZON on Dec 14, 2026 with card ending 1234", Type.EXPENSE, "USD", 45.1, "Amazon").bank);
        at("CAD", "", "Purchase of $20.00 at TIM HORTONS with card ending 1234", Type.EXPENSE, "CAD", 20, "Tim Hortons");
        at("EUR", "", "1.234,56 € paid to IKEA with card *1234", Type.EXPENSE, "EUR", 1234.56, "IKEA");
        at("EUR", "", "Card *1234: 12,50 EUR spent at LIDL", Type.EXPENSE, "EUR", 12.5, "Lidl");
        at("GBP", "", "£9.99 was paid to NETFLIX from your account ending 1234", Type.EXPENSE, "GBP", 9.99, "Netflix");
        Entry e = at("KES", "MPESA", "TLE1ABC Confirmed. Ksh1,500.00 sent to JANE DOE on 14/12/26. New M-PESA balance is Ksh2,300.00.", Type.EXPENSE, "KES", 1500, "Jane Doe");
        assertEquals("Mpesa", e.bank);
        at("NGN", "", "Acct:***123 Amt:NGN5,000.00 DR Desc: POS Avail Bal: NGN12,000.00", Type.EXPENSE, "NGN", 5000, null);
        at("PKR", "", "Rs. 2,500 debited from a/c **1234 at IMTIAZ STORE", Type.EXPENSE, "PKR", 2500, "Imtiaz Store");
        at("PKR", "HDFCBK", "Rs. 2,500 debited from a/c **1234 to VPA a@b", Type.EXPENSE, "INR", 2500, null);
        at("SAR", "SBIUPI", "Dear UPI user A/C X1234 debited by 250.0 on date 14Dec26 trf to RAMESH Refno 634512345678 -SBI", Type.EXPENSE, "INR", 250, "Ramesh");
        at("IDR", "", "Rp50.000 paid to GOJEK from account *1234", Type.EXPENSE, "IDR", 50000, "Gojek");
        at("ZAR", "", "R150.00 paid from account *1234 at CHECKERS", Type.EXPENSE, "ZAR", 150, "Checkers");
        at("JPY", "", "¥1,200 spent at LAWSON on card *1234", Type.EXPENSE, "JPY", 1200, "Lawson");
        assertEquals(Dates.day(2027, 1, 5), at("USD", "", "Your loan installment of $300.00 is due on 01/05/2027", Type.EMI_DUE, "USD", 300, null).dueDate);
        assertEquals(Dates.day(2026, 12, 25), Dates.first("12/25/2026", NOW, false));
        at("USD", "", "Refund of $49.00 from AMAZON credited to card *4471", Type.REFUND, "USD", 49, "Amazon");
        assertNull(Parser.parse(new Message("", "ALL 500 seats at the sale are paid", NOW), "USD"));
    }

    @Test public void waysToWriteNumbers() {
        assertEquals(1234560, Currencies.thousandths("1,234.56", "USD"));
        assertEquals(1234560, Currencies.thousandths("1.234,56", "EUR"));
        assertEquals(1234560, Currencies.thousandths("1 234,56", "EUR"));
        assertEquals(100000000, Currencies.thousandths("1,00,000", "INR"));
        assertEquals(50000000, Currencies.thousandths("50.000", "VND"));
        assertEquals(12750, Currencies.thousandths("12.750", "KWD"));
        assertEquals(1234567000, Currencies.thousandths("1'234'567", "CHF"));
    }

    @Test public void ignoresNoise() {
        skip("123456 is your OTP for txn of Rs.500 at AMAZON on card XX1234. Do not share with anyone.");
        skip("رمز التحقق 4455 لعملية شراء بمبلغ 150 ريال");
        skip("Rs.250 declined on your card XX1234 at SWIGGY due to insufficient balance");
        skip("عملية مرفوضة\nشراء\nمبلغ: 57 ريال\nرصيد غير كاف");
        skip("RAHUL has requested Rs.500 on Google Pay. Approve in the app");
        skip("Congratulations! You are pre-approved for a personal loan of Rs 5,00,000. Apply now");
        skip("Flat 50% off up to Rs 200 on your first order. T&C apply");
        skip("Your parcel arrives today between 2 and 4");
        assertNull(parse("+966501234567", "I sent Rs 500 to your account, received?"));
        assertNull(parse("AD-HDFCBK-P", "Rs.500 credited to A/c XX1234"));
        assertNotNull(parse("VM-HDFCBK-T", "Rs.500 debited from A/c XX1234 to VPA a@b. Never share your OTP with anyone"));
    }
}
