package in.lifeos.app;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.regex.Pattern;

/** What may leave the phone, and how each message is identified. The same rules as src/lib/phone/sms.ts. */
final class BankFilter {
    private static final Pattern CODE = Pattern.compile("\\bOTP\\b|one[- ]time password", Pattern.CASE_INSENSITIVE);
    private static final Pattern BANK = Pattern.compile("KCCBL|\\bSBI\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern MOVED = Pattern.compile("debited|credited|withdrawn", Pattern.CASE_INSENSITIVE);

    private BankFilter() {}

    static boolean isBankPayment(String body) {
        return !CODE.matcher(body).find() && BANK.matcher(body).find() && MOVED.matcher(body).find();
    }

    static String signalId(String sender, long sentMs, String body) {
        try {
            byte[] h = MessageDigest.getInstance("SHA-256").digest((sender + "|" + sentMs + "|" + body).getBytes(StandardCharsets.UTF_8));
            StringBuilder s = new StringBuilder(64);
            for (byte b : h) s.append(Character.forDigit((b >> 4) & 15, 16)).append(Character.forDigit(b & 15, 16));
            return s.toString();
        } catch (NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }
}
