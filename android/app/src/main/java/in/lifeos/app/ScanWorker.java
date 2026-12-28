package in.lifeos.app;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.provider.Telephony;
import androidx.annotation.NonNull;
import androidx.work.Constraints;
import androidx.work.BackoffPolicy;
import androidx.work.Data;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Reads the inbox and sends bank payments. A message is only passed over once the server has said it is stored,
 * so a dead battery, no signal or a server fault delays a payment but cannot lose it.
 */
public final class ScanWorker extends Worker {
    static final String DONE = "in.lifeos.app.SCANNED";
    private static final int BATCH = 20;
    private static final long OVERLAP = 10 * 60_000L;
    private static final Object ONE_AT_A_TIME = new Object();

    public ScanWorker(@NonNull Context c, @NonNull WorkerParameters p) { super(c, p); }

    private static Constraints online() { return new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build(); }

    /** @param since 0 for new messages, or the time a catch-up should start from. */
    static void now(Context c, long since, long waitSeconds) {
        OneTimeWorkRequest r = new OneTimeWorkRequest.Builder(ScanWorker.class).setConstraints(online())
            .setInputData(new Data.Builder().putLong("since", since).build())
            .setInitialDelay(waitSeconds, TimeUnit.SECONDS)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS).build();
        // Replacing is safe: the next scan starts from the same place.
        WorkManager.getInstance(c).enqueueUniqueWork(since > 0 ? "catchup" : "scan", ExistingWorkPolicy.REPLACE, r);
    }

    static void everySixHours(Context c) {
        WorkManager.getInstance(c).enqueueUniquePeriodicWork("check", ExistingPeriodicWorkPolicy.KEEP,
            new PeriodicWorkRequest.Builder(ScanWorker.class, 6, TimeUnit.HOURS).setConstraints(online()).build());
    }

    static final class Sms {
        String id, sender, body;
        long sent, received;
    }

    /** Bank payments received after a time, oldest first. Everything else is read here and dropped here. */
    static List<Sms> inbox(Context c, long after) {
        List<Sms> out = new ArrayList<>();
        try (Cursor q = c.getContentResolver().query(Telephony.Sms.Inbox.CONTENT_URI,
                new String[]{Telephony.Sms.ADDRESS, Telephony.Sms.BODY, Telephony.Sms.DATE, Telephony.Sms.DATE_SENT},
                Telephony.Sms.DATE + " > ?", new String[]{String.valueOf(after)}, Telephony.Sms.DATE + " ASC")) {
            while (q != null && q.moveToNext()) {
                String body = q.getString(1);
                if (body == null || !BankFilter.isBankPayment(body)) continue;
                Sms m = new Sms();
                m.sender = q.getString(0) == null ? "" : q.getString(0);
                m.body = body;
                m.received = q.getLong(2);
                m.sent = q.getLong(3) > 0 ? q.getLong(3) : m.received;
                m.id = BankFilter.signalId(m.sender, m.sent, m.body);
                out.add(m);
            }
        }
        return out;
    }

    static boolean canRead(Context c) { return c.checkSelfPermission(Manifest.permission.READ_SMS) == PackageManager.PERMISSION_GRANTED; }

    /** New payments still on the phone. */
    static List<Sms> waiting(Context c, Store s) {
        if (!canRead(c) || !s.p.contains("marker")) return new ArrayList<>();
        Set<String> done = new HashSet<>(s.recent());
        List<Sms> all = inbox(c, s.p.getLong("marker", 0) - OVERLAP);
        long from = s.p.getLong("first", 0);
        all.removeIf(m -> done.contains(m.id) || m.received < from);
        return all;
    }

    /** Payments from before this phone was connected. Later ones belong to the normal scan. */
    private static List<Sms> older(Context c, Store s, long since) {
        List<Sms> all = inbox(c, since);
        long first = s.p.getLong("first", Long.MAX_VALUE);
        all.removeIf(m -> m.received >= first);
        return all;
    }

    @NonNull @Override public Result doWork() {
        synchronized (ONE_AT_A_TIME) { return work(); }
    }

    private Result work() {
        Context c = getApplicationContext();
        Store s = new Store(c);
        String token = s.token();
        long since = getInputData().getLong("since", 0);
        if (token == null) return finish(0, "This phone is not connected yet.", Result.success());
        try {
            boolean read = canRead(c);
            long started = System.currentTimeMillis();
            List<Sms> list = !read ? new ArrayList<>() : since > 0 ? older(c, s, since) : waiting(c, s);
            int i = 0;
            do {   // runs once even with nothing to send, so the server knows the phone is alive
                List<Sms> part = list.subList(i, Math.min(list.size(), i + BATCH));
                JSONArray out = new JSONArray();
                long newest = 0;
                for (Sms m : part) {
                    out.put(new JSONObject().put("id", m.id).put("sender", m.sender).put("at", m.sent).put("body", m.body));
                    newest = Math.max(newest, m.received);
                }
                JSONObject r = Api.post("/api/ingest/phone", token, new JSONObject().put("version", BuildConfig.VERSION_NAME).put("sms", read)
                    .put("lastSmsAt", Math.max(newest, s.p.getLong("lastSmsAt", 0))).put("backfill", since > 0).put("messages", out));
                JSONArray stored = r.getJSONArray("stored");
                List<String> ids = new ArrayList<>();
                for (int k = 0; k < stored.length(); k++) ids.add(stored.getString(k));
                if (!ids.isEmpty()) s.sent(ids, newest);
                JSONArray logged = r.optJSONArray("logged");
                for (int k = 0; logged != null && k < logged.length(); k++) Notices.payment(c, logged.getJSONObject(k));
                if (ids.size() < part.size()) return again("The server could not save a payment yet. It will be tried again.");
                if (since == 0 && newest > 0) s.p.edit().putLong("marker", Math.max(newest, s.p.getLong("marker", 0))).apply();
                i += part.size();
            } while (i < list.size());
            if (since == 0 && read) s.p.edit().putLong("marker", Math.max(started - OVERLAP, s.p.getLong("marker", 0))).apply();
            s.p.edit().remove("error").apply();
            if (since == 0) { Brief.schedule(c); Brief.check(c, false); }
            return finish(list.size(), null, Result.success());
        } catch (Api.Refused e) {
            s.unpaired();
            return finish(0, "This phone was disconnected. Open Life OS to connect it again.", Result.success());
        } catch (Exception e) {
            return again("Could not reach Life OS. Payments are safe on this phone and will be sent later.");
        }
    }

    private Result again(String why) {
        new Store(getApplicationContext()).error(why);
        return finish(0, why, Result.retry());
    }

    private Result finish(int found, String error, Result r) {
        getApplicationContext().sendBroadcast(new Intent(DONE).setPackage(getApplicationContext().getPackageName())
            .putExtra("found", found).putExtra("error", error).putExtra("catchup", getInputData().getLong("since", 0) > 0));
        return r;
    }
}
