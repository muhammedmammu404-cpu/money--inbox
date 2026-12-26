package app.moneyinbox.core;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public final class Message {
    public final String sender;
    public final String body;
    public final long time;

    public Message(String sender, String body, long time) {
        this.sender = sender == null ? "" : sender;
        this.body = body == null ? "" : body;
        this.time = time;
    }

    /** Pasted text to messages, one for each block between empty lines. A past date in the text becomes the message's time. */
    public static List<Message> split(String text, String home, long now) {
        List<Message> out = new ArrayList<>();
        for (String part : text.replace("\r", "").split("\\n\\s*\\n")) {
            String body = part.trim();
            if (body.isEmpty()) continue;
            long day = Dates.first(Parser.digits(body).toLowerCase(Locale.ROOT), now, home.equals("USD"));
            boolean past = day != 0 && day < Dates.startOfDay(now) && day > now - 730 * Dates.DAY;
            out.add(new Message("", body, past ? day + 12 * 3_600_000L : now));
        }
        return out;
    }

    public String id() {
        return Long.toString(time, 36) + "-" + Integer.toHexString((sender + "\n" + body).hashCode());
    }
}
