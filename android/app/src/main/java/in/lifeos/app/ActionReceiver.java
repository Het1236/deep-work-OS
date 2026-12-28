package in.lifeos.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import org.json.JSONObject;

/** Notification buttons and alarms. Reached only from inside this app. */
public final class ActionReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        String action = i.getStringExtra("action");
        if ("leave".equals(action)) { Notices.say(c, "leave", i.getStringExtra("title"), i.getStringExtra("text")); return; }
        if ("quietEnd".equals(action)) { Quiet.end(c); return; }
        if ("morning".equals(action)) { Brief.schedule(c); Brief.check(c, false); return; }
        if ("cash".equals(action)) { Brief.schedule(c); Brief.cash(c); return; }
        String tx = i.getStringExtra("tx"), token = new Store(c).token();
        if (tx == null || token == null) return;
        PendingResult wait = goAsync();
        new Thread(() -> {
            try {
                Api.post("/api/phone/action", token, new JSONObject().put("action", action).put("txId", tx));
                if ("undo".equals(action)) Notices.say(c, tx, "Removed", "That payment is no longer in your budget."); else Notices.manager(c).cancel(tx, 1);
            } catch (Exception e) {
                Notices.say(c, tx, "That did not go through", "Nothing was changed. Open Life OS to change it.");
            } finally { wait.finish(); }
        }).start();
    }
}
