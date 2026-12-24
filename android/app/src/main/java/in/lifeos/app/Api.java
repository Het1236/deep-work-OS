package in.lifeos.app;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import org.json.JSONException;
import org.json.JSONObject;

final class Api {
    static final class Refused extends IOException { Refused() { super("refused"); } }

    private Api() {}

    static JSONObject post(String path, String token, JSONObject body) throws IOException, JSONException {
        HttpURLConnection c = (HttpURLConnection) new URL(BuildConfig.SITE + path).openConnection();
        try {
            c.setRequestMethod("POST");
            c.setInstanceFollowRedirects(false);   // a token must never follow a redirect to somewhere else
            c.setConnectTimeout(15_000);
            c.setReadTimeout(65_000);
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/json");
            if (token != null) c.setRequestProperty("Authorization", "Bearer " + token);
            c.getOutputStream().write(body.toString().getBytes(StandardCharsets.UTF_8));
            int status = c.getResponseCode();
            if (status == 401) throw new Refused();
            if (status != 200) throw new IOException("server answered " + status);
            try (InputStream in = c.getInputStream()) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
                return new JSONObject(out.toString("UTF-8"));
            }
        } finally { c.disconnect(); }
    }
}
