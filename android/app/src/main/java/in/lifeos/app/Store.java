package in.lifeos.app;

import android.content.Context;
import android.content.SharedPreferences;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** The few things the phone remembers. Private to this app and never backed up. */
final class Store {
    final SharedPreferences p;

    Store(Context c) { p = c.getSharedPreferences("lifeos", Context.MODE_PRIVATE); }

    String token() { return p.getString("token", null); }

    void paired(String token) {
        SharedPreferences.Editor e = p.edit().putString("token", token).remove("error");
        // Older messages wait for the catch-up screen, where nothing is added without a tick.
        long now = System.currentTimeMillis();
        if (!p.contains("marker")) e.putLong("marker", now).putLong("first", now);
        e.apply();
    }

    /** The server no longer knows this phone. Kept messages stay in the inbox, so nothing is lost. */
    void unpaired() { p.edit().remove("token").putString("error", "This phone was disconnected. Open Life OS to connect it again.").apply(); }

    void error(String text) { p.edit().putString("error", text).apply(); }

    List<String> recent() {
        String s = p.getString("recent", "");
        return s.isEmpty() ? new ArrayList<>() : new ArrayList<>(Arrays.asList(s.split(",")));
    }

    void sent(List<String> ids, long newest) {
        List<String> all = recent();
        all.addAll(ids);
        if (all.size() > 200) all = all.subList(all.size() - 200, all.size());
        String today = LocalDate.now().toString();
        int before = today.equals(p.getString("sentDay", "")) ? p.getInt("sentToday", 0) : 0;
        p.edit().putString("recent", String.join(",", all)).putString("sentDay", today).putInt("sentToday", before + ids.size())
            .putLong("lastSentAt", System.currentTimeMillis()).putLong("lastSmsAt", Math.max(newest, p.getLong("lastSmsAt", 0))).apply();
    }

    int sentToday() { return LocalDate.now().toString().equals(p.getString("sentDay", "")) ? p.getInt("sentToday", 0) : 0; }
}
