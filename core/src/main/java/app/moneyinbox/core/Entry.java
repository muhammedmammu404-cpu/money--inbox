package app.moneyinbox.core;

/** One thing that a bank message told us. */
public final class Entry {
    public enum Type { SALARY, INCOME, EXPENSE, REFUND, TRANSFER, EMI_PAID, EMI_DUE, BILL_DUE, IGNORED }

    public String id = "";
    public Type type;
    public String currency = "";
    /** Thousandths of the currency unit, because Gulf dinars use three decimals. */
    public long amount;
    public long time;
    public String party = "";
    public String category = "";
    public String bank = "";
    public String account = "";
    public String ref = "";
    /** What the message says is left in the account, in thousandths, or -1. */
    public long balance = -1;
    /** Which way the money moved in the account: 1 in, -1 out, 0 when it didn't. */
    public int flow;
    /** The message is about a card, so its number may not be a bank account's. */
    public boolean card;
    /** Debit cards pay from a bank account. Credit cards have a limit of their own, which isn't the person's money. */
    public boolean debitCard, creditCard;
    /** The card's own number, when the message gives one. */
    public String cardNumber = "";
    /** About a card whose money isn't in any of the accounts, such as a credit card. */
    boolean outside;
    /** How many EMIs are left after this one, or -1 when the message doesn't say. */
    public int left = -1;
    /** Start of the due day in local time, or 0 when the message gives none. */
    public long dueDate;
    public boolean overdue;
    public boolean edited;
    public String sender = "";
    public String body = "";

    public boolean isDue() { return type == Type.EMI_DUE || type == Type.BILL_DUE; }
    public boolean isMoneyIn() { return type == Type.SALARY || type == Type.INCOME || type == Type.REFUND; }
    public boolean isMoneyOut() { return type == Type.EXPENSE || type == Type.EMI_PAID; }
}
