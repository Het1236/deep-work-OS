package in.lifeos.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.widget.RemoteViews;
import java.time.LocalDate;

/** Money left today and what is next. Yesterday's numbers are never shown as today's. */
public final class Widget extends AppWidgetProvider {
    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { draw(c); }

    static void draw(Context c) {
        Store s = new Store(c);
        boolean fresh = LocalDate.now().toString().equals(s.p.getString("widgetDay", ""));
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        v.setTextViewText(R.id.left, fresh ? s.p.getString("widgetLeft", "Life OS") : "Good to see you");
        v.setTextViewText(R.id.next, fresh ? s.p.getString("widgetNext", "") : "Tap to load today");
        v.setOnClickPendingIntent(R.id.root, Notices.open(c, "today"));
        v.setOnClickPendingIntent(R.id.pay, Notices.open(c, "quick"));
        v.setOnClickPendingIntent(R.id.plus, Notices.open(c, "today:speak"));
        AppWidgetManager.getInstance(c).updateAppWidget(new ComponentName(c, Widget.class), v);
    }
}
