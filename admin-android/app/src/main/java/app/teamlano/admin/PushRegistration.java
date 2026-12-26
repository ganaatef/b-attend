package app.teamlano.admin;

import android.content.Context;
import android.content.SharedPreferences;
import android.webkit.CookieManager;
import org.json.JSONObject;
import javax.net.ssl.HttpsURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.time.Instant;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.atomic.AtomicInteger;
import com.google.firebase.messaging.FirebaseMessaging;

final class PushRegistration {
    static final String ORIGIN = "https://teamlano.com";
    private static final String ENDPOINT = "/api/platform-admin/push";
    private static final ExecutorService IO = Executors.newSingleThreadExecutor();
    private static final AtomicInteger GENERATION = new AtomicInteger();
    interface Status { void set(String status); }

    static SharedPreferences state(Context c) {
        return c.getSharedPreferences("platform_admin_push", Context.MODE_PRIVATE);
    }
    static boolean active(Context c) {
        return state(c).getLong("expires", 0) > System.currentTimeMillis();
    }
    static String installation(Context c) {
        SharedPreferences s = state(c);
        String id = s.getString("installation", null);
        if (id == null) { id = UUID.randomUUID().toString(); s.edit().putString("installation", id).apply(); }
        return id;
    }
    static void disable(Context c) {
        GENERATION.incrementAndGet();
        state(c).edit().remove("expires").remove("registered").apply();
        c.getSystemService(android.app.NotificationManager.class).cancelAll();
    }
    static String cookie() {
        return CookieManager.getInstance().getCookie(ORIGIN);
    }
    private static HttpsURLConnection request(String path, String method, String cookie, JSONObject data) throws Exception {
        HttpsURLConnection connection = (HttpsURLConnection) new URL(ORIGIN + path).openConnection();
        connection.setInstanceFollowRedirects(false);
        connection.setConnectTimeout(8000); connection.setReadTimeout(8000);
        connection.setRequestMethod(method);
        connection.setRequestProperty("Cookie", cookie);
        connection.setRequestProperty("Origin", ORIGIN);
        connection.setRequestProperty("X-TeamLano-Admin", "native-v1");
        connection.setRequestProperty("Content-Type", "application/json");
        connection.setDoOutput(true);
        try (java.io.OutputStream output = connection.getOutputStream()) {
            output.write(data.toString().getBytes(StandardCharsets.UTF_8));
        }
        return connection;
    }
    static void refresh(Context c, Status status) {
        if (!AdminApp.configured()) { status.set("الإشعارات غير مهيّأة في هذه النسخة"); return; }
        String cookie = cookie();
        if (cookie == null || !cookie.contains("battend_session=")) {
            disable(c); status.set("سجّل الدخول لتفعيل الإشعارات"); return;
        }
        int generation = GENERATION.incrementAndGet();
        FirebaseMessaging.getInstance().getToken().addOnSuccessListener(token -> {
            IO.execute(() -> {
                if (GENERATION.get() != generation) return;
                try {
                    JSONObject data = new JSONObject().put("installationId", installation(c)).put("token", token)
                        .put("locale", Locale.getDefault().getLanguage().equals("en") ? "en" : "ar");
                    HttpsURLConnection connection = request(ENDPOINT, "POST", cookie, data);
                    try {
                        if (connection.getResponseCode() != 200) {
                            if (GENERATION.get() == generation) { disable(c); status.set("تعذر تسجيل الإشعارات — راجع تسجيل الدخول أو إعداد الخادم"); }
                            return;
                        }
                        try (InputStream stream = connection.getInputStream()) {
                            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                            byte[] buffer = new byte[1024];
                            for (int n; (n = stream.read(buffer)) != -1;) {
                                if (bytes.size() + n > 16384) throw new IllegalStateException("Response too large");
                                bytes.write(buffer, 0, n);
                            }
                            JSONObject result = new JSONObject(new String(bytes.toByteArray(), StandardCharsets.UTF_8));
                            if (GENERATION.get() == generation && result.optBoolean("ok")) {
                                long expires = Instant.parse(result.getString("expiresAt")).toEpochMilli();
                                state(c).edit().putLong("expires", expires).putBoolean("registered", true).apply();
                                status.set("تم تسجيل الإشعارات");
                            }
                        }
                    } finally { connection.disconnect(); }
                } catch (Exception e) {
                    if (GENERATION.get() == generation) status.set("تعذر الاتصال بخادم الإشعارات");
                }
            });
        }).addOnFailureListener(error -> status.set("تعذر الحصول على رمز الإشعارات"));
    }
    static void logout(Context c, Runnable done) {
        String current = cookie(); disable(c);
        IO.execute(() -> {
            if (current != null && current.contains("battend_session=")) {
                try {
                    HttpsURLConnection connection = request("/api/auth/logout", "POST", current, new JSONObject());
                    try { connection.getResponseCode(); } finally { connection.disconnect(); }
                } catch (Exception ignored) { }
            }
            if (AdminApp.configured()) FirebaseMessaging.getInstance().deleteToken();
            done.run();
        });
    }
}
