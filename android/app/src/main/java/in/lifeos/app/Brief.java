package in.lifeos.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import androidx.annotation.NonNull;
import androidx.work.Constraints;
import androidx.work.Data;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.OutOfQuotaPolicy;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** The morning summary, the money watch and the Sunday cash count. */
public final class Brief extends Worker {
    private static final LocalTime CASH_AT = LocalTime.of(20, 0), DAY_FROM = LocalTime.of(7, 0), DAY_TO = LocalTime.of(22, 0);
    private static final int LATE_HOURS = 4, AT_ONCE = 3, REMEMBER = 200;
    private static final Object ONE_AT_A_TIME = new Object();

    public Brief(@NonNull Context c, @NonNull WorkerParameters p) { super(c, p); }

    static LocalTime at(Store s) { try { return LocalTime.parse(s.p.getString("morningAt", "07:30")); } catch (RuntimeException e) { return LocalTime.of(7, 30); } }

    private static PendingIntent alarm(Context c, String what) {
        return PendingIntent.getBroadcast(c, 0, new Intent(c, ActionReceiver.class).setAction("brief." + what).putExtra("action", what), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static void set(Context c, String what, boolean on, LocalDateTime when) {
        AlarmManager a = c.getSystemService(AlarmManager.class);
        PendingIntent p = alarm(c, what);
        a.cancel(p);
        if (on) a.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, when.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli(), p);
    }

    /** Safe to call often. Alarms are lost when the phone restarts, so every payment check sets them again. */
    static void schedule(Context c) {
        Store s = new Store(c);
        LocalDateTime now = LocalDateTime.now(), m = LocalDate.now().atTime(at(s)), k = LocalDate.now().with(TemporalAdjusters.nextOrSame(DayOfWeek.SUNDAY)).atTime(CASH_AT);
        set(c, "morning", s.p.getBoolean("alertMorning", true), m.isAfter(now) ? m : m.plusDays(1));
        set(c, "cash", s.p.getBoolean("alertCash", true), k.isAfter(now) ? k : k.plusWeeks(1));
    }

    /** @param always true when the person asked to see the morning summary now. */
    static void check(Context c, boolean always) {
        OneTimeWorkRequest.Builder b = new OneTimeWorkRequest.Builder(Brief.class).setInputData(new Data.Builder().putBoolean("always", always).build())
            .setConstraints(new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build());
        if (Build.VERSION.SDK_INT >= 31) b.setExpedited(OutOfQuotaPolicy.RUN_AS_NON_EXPEDITED_WORK_REQUEST);
        WorkManager.getInstance(c).enqueueUniqueWork(always ? "briefnow" : "brief", ExistingWorkPolicy.REPLACE, b.build());
    }

    static void cash(Context c) {
        Store s = new Store(c);
        String last = s.p.getString("cashDone", "");
        // Counted on the day itself: nothing to ask.
        if (!s.p.getBoolean("alertCash", true) || s.token() == null || last.compareTo(LocalDate.now().toString()) >= 0) return;
        Notices.brief(c, Notices.CASH, "cash", "Count your cash", "One minute: count what is in your wallet, and Life OS finds what was not written down.", "cash");
    }

    @NonNull @Override public Result doWork() { synchronized (ONE_AT_A_TIME) { return work(); } }

    private Result work() {
        Context c = getApplicationContext();
        Store s = new Store(c);
        if (s.token() == null) return Result.success();
        boolean always = getInputData().getBoolean("always", false);
        LocalDateTime now = LocalDateTime.now(), due = LocalDate.now().atTime(at(s));
        String today = LocalDate.now().toString();
        // A phone that was off at the set time still gets the summary, but not in the afternoon.
        boolean morning = always || s.p.getBoolean("alertMorning", true) && !today.equals(s.p.getString("morningSaid", "")) && !now.isBefore(due) && now.isBefore(due.plusHours(LATE_HOURS));
        boolean money = s.p.getBoolean("alertMoney", true) && !now.toLocalTime().isBefore(DAY_FROM) && now.toLocalTime().isBefore(DAY_TO);
        if (!morning && !money) return Result.success();
        try {
            JSONObject r = Api.post("/api/phone/brief", s.token(), new JSONObject().put("morning", morning));
            JSONObject m = r.optJSONObject("morning");
            if (m != null) {
                Notices.brief(c, Notices.MORNING, "morning", m.optString("title"), m.optString("text"), "today");
                if (!always) s.p.edit().putString("morningSaid", today).apply();
            }
            if (money && !always) say(c, s, r.optJSONArray("watch"));
            return Result.success();
        } catch (Api.Refused e) {
            return Result.success();   // the payment check says so
        } catch (Exception e) {
            return getRunAttemptCount() < 4 ? Result.retry() : Result.success();
        }
    }

    /** Each thing is said once. The rest wait on the Money screen. */
    private static void say(Context c, Store s, JSONArray list) {
        if (list == null) return;
        String kept = s.p.getString("watchSaid", "");
        List<String> said = kept.isEmpty() ? new ArrayList<>() : new ArrayList<>(Arrays.asList(kept.split("\n")));
        int shown = 0;
        for (int i = 0; i < list.length(); i++) {
            JSONObject w = list.optJSONObject(i);
            String id = w == null ? "" : w.optString("id").replace('\n', ' ');
            if (id.isEmpty() || said.contains(id)) continue;
            said.add(id);
            if (shown++ < AT_ONCE) Notices.brief(c, Notices.WATCH, id, w.optString("title"), w.optString("text"), w.optString("view", "money"));
        }
        if (said.size() > REMEMBER) said = said.subList(said.size() - REMEMBER, said.size());
        s.p.edit().putString("watchSaid", String.join("\n", said)).apply();
    }
}
