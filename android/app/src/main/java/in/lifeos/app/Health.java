package in.lifeos.app;

import android.content.Context;
import android.content.pm.PackageManager;
import android.health.connect.AggregateRecordsRequest;
import android.health.connect.AggregateRecordsResponse;
import android.health.connect.HealthConnectException;
import android.health.connect.HealthConnectManager;
import android.health.connect.HealthPermissions;
import android.health.connect.ReadRecordsRequestUsingFilters;
import android.health.connect.ReadRecordsResponse;
import android.health.connect.TimeInstantRangeFilter;
import android.health.connect.datatypes.HeartRateRecord;
import android.health.connect.datatypes.OxygenSaturationRecord;
import android.health.connect.datatypes.Record;
import android.health.connect.datatypes.SleepSessionRecord;
import android.health.connect.datatypes.StepsRecord;
import android.os.OutcomeReceiver;
import androidx.annotation.NonNull;
import androidx.annotation.RequiresApi;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Reads sleep, heart rate, blood oxygen and steps from Health Connect, which is part of Android 14 and later. Never writes. */
@RequiresApi(34)
final class Health {
    static final String[] NEEDED = {HealthPermissions.READ_SLEEP, HealthPermissions.READ_HEART_RATE, HealthPermissions.READ_OXYGEN_SATURATION, HealthPermissions.READ_STEPS};
    // By name, because the first version of Android 14 does not know it yet.
    static final String BACKGROUND = "android.permission.health.READ_HEALTH_DATA_IN_BACKGROUND";
    private static final String SAMSUNG = "com.sec.android.app.shealth";

    private final HealthConnectManager from;
    private final Context c;
    private final ZoneId zone = ZoneId.systemDefault();

    Health(Context c) { this.c = c; from = c.getSystemService(HealthConnectManager.class); }

    private static boolean has(Context c, String p) { return c.checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED; }
    static boolean allowed(Context c) { return has(c, HealthPermissions.READ_SLEEP) && has(c, HealthPermissions.READ_HEART_RATE); }
    static boolean inBackground(Context c) { return has(c, BACKGROUND); }

    private static <T> T wait(CompletableFuture<T> f) throws Exception { return f.get(60, TimeUnit.SECONDS); }

    private static <T> OutcomeReceiver<T, HealthConnectException> into(CompletableFuture<T> f) {
        return new OutcomeReceiver<>() {
            @Override public void onResult(T r) { f.complete(r); }
            @Override public void onError(@NonNull HealthConnectException e) { f.completeExceptionally(e); }
        };
    }

    private interface Each<T> { void take(T r); }

    private <T extends Record> void read(Class<T> type, Instant a, Instant b, Each<T> each) throws Exception {
        long token = -1;
        do {
            ReadRecordsRequestUsingFilters.Builder<T> q = new ReadRecordsRequestUsingFilters.Builder<>(type)
                .setTimeRangeFilter(new TimeInstantRangeFilter.Builder().setStartTime(a).setEndTime(b).build()).setPageSize(1000);
            if (token != -1) q.setPageToken(token); else q.setAscending(true);
            CompletableFuture<ReadRecordsResponse<T>> f = new CompletableFuture<>();
            from.readRecords(q.build(), Runnable::run, into(f));
            ReadRecordsResponse<T> r = wait(f);
            for (T x : r.getRecords()) each.take(x);
            token = r.getNextPageToken();
        } while (token != -1);
    }

    private static boolean samsung(Record r) { return SAMSUNG.equals(r.getMetadata().getDataOrigin().getPackageName()); }

    /** Average per minute. The watch wins over other apps wherever it measured anything in this stretch. */
    private static final class Minutes {
        final long start; final int[][] sum, count; boolean watch;
        Minutes(Instant a, Instant b) { start = a.toEpochMilli(); int n = (int) ((b.toEpochMilli() - start) / 60_000) + 1; sum = new int[2][n]; count = new int[2][n]; }
        void add(boolean s, long at, long bpm) {
            int i = (int) Math.floorDiv(at - start, 60_000L), k = s ? 0 : 1;
            if (i < 0 || i >= sum[k].length || bpm < 25 || bpm > 240) return;
            sum[k][i] += (int) bpm; count[k][i]++;
            if (s) watch = true;
        }
        JSONArray cut(long a, long b) {
            JSONArray out = new JSONArray();
            int k = watch ? 0 : 1;
            for (long t = a; t < b; t += 60_000) {
                int i = (int) Math.floorDiv(t - start, 60_000L);
                out.put(i < 0 || i >= sum[k].length || count[k][i] == 0 ? 0 : Math.round((float) sum[k][i] / count[k][i]));
            }
            return out;
        }
    }

    private long steps(Instant a, Instant b) throws Exception {
        CompletableFuture<AggregateRecordsResponse<Long>> f = new CompletableFuture<>();
        from.aggregate(new AggregateRecordsRequest.Builder<Long>(new TimeInstantRangeFilter.Builder().setStartTime(a).setEndTime(b).build())
            .addAggregationType(StepsRecord.STEPS_COUNT_TOTAL).build(), Runnable::run, into(f));
        Long n = wait(f).get(StepsRecord.STEPS_COUNT_TOTAL);
        return n == null ? 0 : n;
    }

    /** Everything for these days, first to last. A night belongs to the day it ends on. */
    JSONObject days(LocalDate first, LocalDate last) throws Exception {
        Instant now = Instant.now(), a = first.atStartOfDay(zone).toInstant(), end = last.plusDays(1).atStartOfDay(zone).toInstant(), b = end.isAfter(now) ? now : end;
        Instant early = a.minusSeconds(20 * 3600);
        Minutes heart = new Minutes(early, b);
        read(HeartRateRecord.class, early, b, r -> { boolean s = samsung(r); for (HeartRateRecord.HeartRateSample x : r.getSamples()) heart.add(s, x.getTime().toEpochMilli(), x.getBeatsPerMinute()); });

        List<double[]> oxygen = new ArrayList<>();
        if (has(c, HealthPermissions.READ_OXYGEN_SATURATION)) read(OxygenSaturationRecord.class, early, b, r -> {
            double v = r.getPercentage().getValue();
            oxygen.add(new double[]{r.getTime().toEpochMilli(), v <= 1 ? v * 100 : v});
        });

        List<SleepSessionRecord> sleep = new ArrayList<>();
        read(SleepSessionRecord.class, early, b, sleep::add);
        if (sleep.stream().anyMatch(Health::samsung)) sleep.removeIf(r -> !samsung(r));
        JSONArray nights = new JSONArray();
        for (SleepSessionRecord r : sleep) {
            if (r.getEndTime().isBefore(a)) continue;
            long s = r.getStartTime().toEpochMilli(), e = r.getEndTime().toEpochMilli();
            JSONArray stages = new JSONArray(), ox = new JSONArray();
            for (SleepSessionRecord.Stage g : r.getStages())
                stages.put(new JSONArray().put((g.getStartTime().toEpochMilli() - s) / 1000).put((g.getEndTime().toEpochMilli() - g.getStartTime().toEpochMilli()) / 1000).put(g.getType()));
            for (double[] o : oxygen) if (o[0] >= s && o[0] <= e) ox.put(o[1]);
            nights.put(new JSONObject().put("start", s).put("end", e).put("stages", stages).put("hr", heart.cut(s, e)).put("spo2", ox));
        }

        JSONArray days = new JSONArray();
        for (LocalDate d = first; !d.isAfter(last); d = d.plusDays(1)) {
            Instant x = d.atStartOfDay(zone).toInstant(), y = d.plusDays(1).atStartOfDay(zone).toInstant();
            if (y.isAfter(now)) y = now;
            if (!y.isAfter(x)) break;
            days.put(day(d, heart.cut(x.toEpochMilli(), y.toEpochMilli()), has(c, HealthPermissions.READ_STEPS) ? steps(x, y) : 0));
        }
        return new JSONObject().put("nights", nights).put("days", days);
    }

    private static JSONObject day(LocalDate d, JSONArray hr, long steps) throws JSONException { return new JSONObject().put("date", d.toString()).put("hr", hr).put("steps", steps); }
}
