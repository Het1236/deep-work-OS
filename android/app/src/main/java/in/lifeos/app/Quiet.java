package in.lifeos.app;

import android.app.AlarmManager;
import android.app.NotificationManager;
import android.app.NotificationManager.Policy;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

/** Do Not Disturb during focus. Whatever the phone was set to before comes back afterwards. */
final class Quiet {
    private Quiet() {}

    static boolean allowed(Context c) { return c.getSystemService(NotificationManager.class).isNotificationPolicyAccessGranted(); }

    private static PendingIntent alarm(Context c) {
        return PendingIntent.getBroadcast(c, 0, new Intent(c, ActionReceiver.class).setAction("quietEnd").putExtra("action", "quietEnd"),
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    static void start(Context c, int minutes) {
        if (!allowed(c)) return;
        NotificationManager m = c.getSystemService(NotificationManager.class);
        SharedPreferences p = new Store(c).p;
        if (!p.getBoolean("quiet", false)) {
            Policy was = m.getNotificationPolicy();
            p.edit().putBoolean("quiet", true).putInt("quietFilter", m.getCurrentInterruptionFilter()).putInt("quietCat", was.priorityCategories)
                .putInt("quietCalls", was.priorityCallSenders).putInt("quietTexts", was.priorityMessageSenders).putInt("quietFx", was.suppressedVisualEffects).apply();
        }
        m.setNotificationPolicy(new Policy(Policy.PRIORITY_CATEGORY_CALLS | Policy.PRIORITY_CATEGORY_ALARMS | Policy.PRIORITY_CATEGORY_MEDIA,
            Policy.PRIORITY_SENDERS_STARRED, Policy.PRIORITY_SENDERS_STARRED));
        m.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_PRIORITY);
        // Ends by itself even if the app has been closed.
        c.getSystemService(AlarmManager.class).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, System.currentTimeMillis() + Math.max(1, minutes) * 60_000L, alarm(c));
    }

    static void end(Context c) {
        c.getSystemService(AlarmManager.class).cancel(alarm(c));
        SharedPreferences p = new Store(c).p;
        if (!p.getBoolean("quiet", false) || !allowed(c)) return;
        NotificationManager m = c.getSystemService(NotificationManager.class);
        m.setNotificationPolicy(new Policy(p.getInt("quietCat", 0), p.getInt("quietCalls", 0), p.getInt("quietTexts", 0), p.getInt("quietFx", 0)));
        int was = p.getInt("quietFilter", NotificationManager.INTERRUPTION_FILTER_ALL);
        m.setInterruptionFilter(was == NotificationManager.INTERRUPTION_FILTER_UNKNOWN ? NotificationManager.INTERRUPTION_FILTER_ALL : was);
        p.edit().putBoolean("quiet", false).apply();
    }
}
