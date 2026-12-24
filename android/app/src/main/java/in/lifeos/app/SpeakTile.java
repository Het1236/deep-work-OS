package in.lifeos.app;

import android.content.Intent;
import android.os.Build;
import android.service.quicksettings.TileService;

/** Pull down, tap, talk. */
public final class SpeakTile extends TileService {
    @SuppressWarnings("deprecation")
    @Override public void onClick() {
        unlockAndRun(() -> {
            if (Build.VERSION.SDK_INT >= 34) startActivityAndCollapse(Notices.open(this, "today:speak"));
            else startActivityAndCollapse(new Intent(this, MainActivity.class).putExtra("view", "today:speak").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        });
    }
}
