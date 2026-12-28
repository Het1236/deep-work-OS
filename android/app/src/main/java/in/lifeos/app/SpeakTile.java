package in.lifeos.app;

import android.annotation.SuppressLint;
import android.content.Intent;
import android.os.Build;
import android.service.quicksettings.TileService;

/** Pull down, tap, talk. */
public class SpeakTile extends TileService {
    String view() { return "today:speak"; }

    @SuppressLint("StartActivityAndCollapseDeprecated") // the old call only runs below Android 14
    @SuppressWarnings("deprecation")
    @Override public void onClick() {
        unlockAndRun(() -> {
            if (Build.VERSION.SDK_INT >= 34) startActivityAndCollapse(Notices.open(this, view()));
            else startActivityAndCollapse(new Intent(this, MainActivity.class).putExtra("view", view()).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        });
    }
}
