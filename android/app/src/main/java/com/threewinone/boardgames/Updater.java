package com.threewinone.boardgames;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.core.content.FileProvider;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import org.json.JSONObject;

/**
 * Only in the build that people install from the site, never in the one for Google Play, which updates by itself.
 * Reads one small file from the site; when it names a newer version, downloads it, checks that it arrived whole and opens Android's installer.
 */
public class Updater {
    static final String SITE = "https://moyal1459-creator.github.io/games/get/";
    private static final int MOST = 60_000_000;
    private final Activity app;
    private final WebView web;
    private volatile boolean busy, closed;

    Updater(Activity app, WebView web) { this.app = app; this.web = web; }
    void close() { closed = true; }

    private void js(String code) { app.runOnUiThread(() -> { if (!closed) web.evaluateJavascript(code, null); }); }
    private void step(String note, boolean done) { js("window.updateStep&&updateStep(" + JSONObject.quote(note) + "," + done + ")"); }

    private static HttpURLConnection open(String name) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(SITE + name).openConnection();
        c.setConnectTimeout(12000); c.setReadTimeout(20000); c.setUseCaches(false);
        if (c.getResponseCode() != 200) throw new java.io.IOException("answer " + c.getResponseCode());
        return c;
    }
    private static JSONObject news() throws Exception {
        HttpURLConnection c = open("version.json?t=" + System.currentTimeMillis() / 60000);
        try (InputStream in = c.getInputStream()) {
            ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[4096]; int n;
            while ((n = in.read(b)) > 0 && o.size() < 20000) o.write(b, 0, n);
            return new JSONObject(o.toString("UTF-8"));
        } finally { c.disconnect(); }
    }

    @JavascriptInterface public int version() { return BuildConfig.VERSION_CODE; }

    @JavascriptInterface public void check() {
        new Thread(() -> {
            try { js("window.updateFound&&updateFound(" + news() + ")"); }
            catch (Exception e) { android.util.Log.i("Updater", "no news: " + e); } // offline: the game goes on as usual
        }).start();
    }

    @JavascriptInterface public void get() {
        if (busy) return;
        busy = true;
        new Thread(() -> {
            try {
                JSONObject v = news();
                File dir = new File(app.getCacheDir(), "update"); dir.mkdirs();
                File f = new File(dir, "3-win-1.apk");
                MessageDigest sum = MessageDigest.getInstance("SHA-256");
                HttpURLConnection c = open("3-win-1.apk?v=" + v.getInt("code"));
                long all = Math.max(1, v.optLong("size", 1)), got = 0; int last = -1;
                try (InputStream in = c.getInputStream(); FileOutputStream out = new FileOutputStream(f)) {
                    byte[] b = new byte[65536]; int n;
                    while ((n = in.read(b)) > 0) {
                        out.write(b, 0, n); sum.update(b, 0, n); got += n;
                        if (got > MOST) throw new java.io.IOException("too big");
                        int p = (int) Math.min(100, got * 100 / all);
                        if (p != last) { last = p; step("מוריד... " + p + "%", false); }
                    }
                } finally { c.disconnect(); }
                StringBuilder hex = new StringBuilder();
                for (byte x : sum.digest()) hex.append(String.format("%02x", x));
                if (!hex.toString().equals(v.getString("sha256"))) { f.delete(); throw new java.io.IOException("not whole"); }
                Uri u = FileProvider.getUriForFile(app, app.getPackageName() + ".update", f);
                app.runOnUiThread(() -> {
                    try {
                        app.startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(u, "application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK));
                        step("ירד. עכשיו לאשר \"עדכן\" בחלון של הטלפון", true);
                    } catch (Exception e) { site(); }
                });
            } catch (Exception e) {
                android.util.Log.w("Updater", "download", e);
                step("ההורדה לא הצליחה. בדוק את האינטרנט ונסה שוב", true);
            } finally { busy = false; }
        }).start();
    }

    /** if the installer cannot be opened: the page with the link */
    private void site() {
        try { app.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(SITE)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Exception e) { android.util.Log.w("Updater", "site", e); }
        step("", true);
    }
}
