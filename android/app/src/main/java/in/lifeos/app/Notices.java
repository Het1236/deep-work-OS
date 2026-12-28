package in.lifeos.app;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import org.json.JSONArray;
import org.json.JSONObject;

final class Notices {
    private static final String MONEY = "payments", LEAVE = "leave";
    static final String MORNING = "morning", WATCH = "watch", CASH = "cash";
    private static final int MAX_REMINDERS = 20;

    private Notices() {}

    static NotificationManager manager(Context c) {
        NotificationManager m = c.getSystemService(NotificationManager.class);
        m.createNotificationChannel(new NotificationChannel(MONEY, "Payments", NotificationManager.IMPORTANCE_DEFAULT));
        m.createNotificationChannel(new NotificationChannel(LEAVE, "Time to leave", NotificationManager.IMPORTANCE_HIGH));
        m.createNotificationChannel(new NotificationChannel(MORNING, "Morning summary", NotificationManager.IMPORTANCE_DEFAULT));
        m.createNotificationChannel(new NotificationChannel(WATCH, "Money watch", NotificationManager.IMPORTANCE_DEFAULT));
        m.createNotificationChannel(new NotificationChannel(CASH, "Weekly cash count", NotificationManager.IMPORTANCE_DEFAULT));
        return m;
    }

    static PendingIntent open(Context c, String view) {
        Intent i = new Intent(c, MainActivity.class).setAction("open." + view).putExtra("view", view).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    /** Amounts stay hidden on a locked screen when the phone hides sensitive notifications. */
    static void payment(Context c, JSONObject p) {
        String tx = p.optString("txId");
        if (tx.isEmpty()) return;
        String amount = "₹" + java.text.NumberFormat.getInstance(new java.util.Locale("en", "IN")).format(p.optDouble("amount"));
        boolean check = p.optBoolean("review");
        String category = p.isNull("category") ? "" : p.optString("category");
        Notification n = new Notification.Builder(c, MONEY).setSmallIcon(R.drawable.ic_mark).setColor(c.getColor(R.color.mint))
            .setContentTitle(amount + ", " + p.optString("title"))
            .setContentText(category.isEmpty() ? "Which category?" : check ? category + "? Tell me if that is right" : "Saved in " + category)
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setContentIntent(open(c, "money")).setAutoCancel(true)
            .addAction(button(c, "Right", "right", tx)).addAction(button(c, "Undo", "undo", tx))
            .addAction(new Notification.Action.Builder(null, "Change", open(c, "money")).build()).build();
        manager(c).notify(tx, 1, n);
    }

    private static Notification.Action button(Context c, String label, String action, String tx) {
        Intent i = new Intent(c, ActionReceiver.class).setAction(action + "." + tx).putExtra("action", action).putExtra("tx", tx);
        return new Notification.Action.Builder(null, label, PendingIntent.getBroadcast(c, 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT)).build();
    }

    /** Sleep and money, so the words stay hidden on a locked screen that hides sensitive notifications. */
    static void brief(Context c, String channel, String tag, String title, String text, String view) {
        manager(c).notify(tag, 1, new Notification.Builder(c, channel).setSmallIcon(R.drawable.ic_mark).setColor(c.getColor(R.color.mint))
            .setContentTitle(title).setContentText(text.replace('\n', ' ')).setStyle(new Notification.BigTextStyle().bigText(text))
            .setVisibility(Notification.VISIBILITY_PRIVATE).setContentIntent(open(c, view)).setAutoCancel(true).build());
    }

    static void say(Context c, String tag, String title, String text) {
        manager(c).notify(tag, 1, new Notification.Builder(c, tag.startsWith("leave") ? LEAVE : MONEY).setSmallIcon(R.drawable.ic_mark)
            .setColor(c.getColor(R.color.mint)).setContentTitle(title).setContentText(text).setContentIntent(open(c, "today")).setAutoCancel(true).build());
    }

    private static PendingIntent alarm(Context c, int slot, JSONObject r) {
        Intent i = new Intent(c, ActionReceiver.class).setAction("leave." + slot).putExtra("action", "leave");
        if (r != null) i.putExtra("title", r.optString("title")).putExtra("text", r.optString("text"));
        return PendingIntent.getBroadcast(c, 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    /** Replaces every "leave by" alarm with today's list. */
    static void reminders(Context c, JSONArray list) {
        AlarmManager a = c.getSystemService(AlarmManager.class);
        for (int i = 0; i < MAX_REMINDERS; i++) {
            JSONObject r = list == null ? null : list.optJSONObject(i);
            PendingIntent p = alarm(c, i, r);
            a.cancel(p);
            if (r != null && r.optLong("at") > System.currentTimeMillis()) a.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, r.optLong("at"), p);
        }
    }
}
