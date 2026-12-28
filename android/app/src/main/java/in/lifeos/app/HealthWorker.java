package in.lifeos.app;

import android.content.Context;
import android.content.Intent;
import android.os.Build;
import androidx.annotation.NonNull;
import androidx.work.BackoffPolicy;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.time.LocalDate;
import java.util.concurrent.TimeUnit;
import org.json.JSONObject;

/** Sends the watch's readings, a few days at a time. Separate from payments, so neither can hold up the other. */
public final class HealthWorker extends Worker {
    static final String DONE = "in.lifeos.app.HEALTH";
    // Health Connect shares the 30 days before permission was given.
    private static final int BACK = 29, PART = 3;
    private static final Object ONE_AT_A_TIME = new Object();

    public HealthWorker(@NonNull Context c, @NonNull WorkerParameters p) { super(c, p); }

    static boolean ready(Context c) { return Build.VERSION.SDK_INT >= 34 && Health.allowed(c); }

    private static Constraints online() { return new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build(); }

    static void now(Context c) {
        if (!ready(c)) return;
        WorkManager w = WorkManager.getInstance(c);
        w.enqueueUniqueWork("health", ExistingWorkPolicy.REPLACE, new OneTimeWorkRequest.Builder(HealthWorker.class).setConstraints(online()).setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 60, TimeUnit.SECONDS).build());
        w.enqueueUniquePeriodicWork("healthcheck", ExistingPeriodicWorkPolicy.KEEP, new PeriodicWorkRequest.Builder(HealthWorker.class, 3, TimeUnit.HOURS).setConstraints(online()).build());
    }

    @NonNull @Override public Result doWork() { synchronized (ONE_AT_A_TIME) { return work(); } }

    private Result work() {
        Context c = getApplicationContext();
        Store s = new Store(c);
        String token = s.token();
        if (token == null || Build.VERSION.SDK_INT < 34 || !Health.allowed(c)) return done(s, null, Result.success());
        try {
            LocalDate today = LocalDate.now(), oldest = today.minusDays(BACK), from = oldest;
            // The watch can deliver late, so the last days are always read again.
            String upTo = s.p.getString("healthUpTo", null);
            if (upTo != null && LocalDate.parse(upTo).minusDays(2).isAfter(oldest)) from = LocalDate.parse(upTo).minusDays(2);
            if (from.isAfter(today)) from = today;
            Health h = new Health(c);
            for (LocalDate d = from; !d.isAfter(today); d = d.plusDays(PART)) {
                LocalDate last = d.plusDays(PART - 1).isAfter(today) ? today : d.plusDays(PART - 1);
                JSONObject r = Api.post("/api/ingest/health", token, h.days(d, last));
                // Only days that held something move the marker, so an empty answer is asked again.
                if (r.optInt("nights") + r.optInt("days") > 0) {
                    s.p.edit().putString("healthUpTo", last.toString()).putLong("healthAt", System.currentTimeMillis()).apply();
                    if (r.optInt("nights") > 0) s.p.edit().putBoolean("healthNights", true).apply();
                }
            }
            return done(s, null, Result.success());
        } catch (Api.Refused e) {
            return done(s, "This phone was disconnected. Open Life OS to connect it again.", Result.success());
        } catch (SecurityException e) {   // asked while the app was closed, without background permission
            return done(s, s.p.getString("healthError", null), Result.success());
        } catch (Exception e) {
            // Health Connect reports a missing background permission this way too.
            if (e.getCause() instanceof SecurityException) return done(s, s.p.getString("healthError", null), Result.success());
            return done(s, "Sleep and heart readings could not be sent. They stay on your phone and are tried again.", getRunAttemptCount() < 5 ? Result.retry() : Result.success());
        }
    }

    private Result done(Store s, String error, Result r) {
        if (error == null) s.p.edit().remove("healthError").apply(); else s.p.edit().putString("healthError", error).apply();
        Context c = getApplicationContext();
        c.sendBroadcast(new Intent(DONE).setPackage(c.getPackageName()).putExtra("error", error));
        return r;
    }
}
