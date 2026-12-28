package in.lifeos.app;

import android.app.Activity;
import android.graphics.Color;
import android.os.Bundle;
import android.widget.ScrollView;
import android.widget.TextView;

/** Android opens this from the health permission screen, under "privacy policy". */
public final class WhyHealth extends Activity {
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        TextView t = new TextView(this);
        t.setText(R.string.why_health);
        t.setTextSize(18);
        t.setTextColor(Color.WHITE);
        t.setLineSpacing(0, 1.3f);
        t.setPadding(64, 200, 64, 100);
        ScrollView s = new ScrollView(this);
        s.addView(t);
        setContentView(s);
    }
}
