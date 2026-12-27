package app.teamlano.admin;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

public final class MainActivity extends Activity {
    private WebView web;
    private TextView status;
    private boolean loggingOut = false;
    private boolean permissionAsked = false;
    private static final String HOME = PushRegistration.ORIGIN + "/admin";

    static boolean allowed(Uri uri) {
        if (!"https".equals(uri.getScheme()) || !"teamlano.com".equalsIgnoreCase(uri.getHost()) ||
            uri.getUserInfo() != null || (uri.getPort() != -1 && uri.getPort() != 443)) return false;
        String path = uri.getPath();
        return path != null && (path.equals("/admin") || path.startsWith("/admin/") ||
            path.equals("/login") || path.equals("/forgot-password") ||
            path.equals("/reset-password") || path.equals("/change-password"));
    }
    private void showStatus(String text) { runOnUiThread(() -> status.setText(text)); }
    private void enablePush() {
        if (!AdminApp.configured()) {
            showStatus("الإشعارات غير مهيّأة في هذه النسخة"); return;
        }
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            showStatus("اسمح بالإشعارات من إعدادات الهاتف");
            if (!permissionAsked) { permissionAsked = true; requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 101); }
            return;
        }
        PushRegistration.refresh(this, this::showStatus);
    }
    @Override public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] result) {
        super.onRequestPermissionsResult(requestCode, permissions, result);
        if (requestCode == 101 && result.length > 0 && result[0] == PackageManager.PERMISSION_GRANTED) enablePush();
    }
    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        // Platform admin can view sensitive financial and personnel records.
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        LinearLayout root = new LinearLayout(this); root.setOrientation(LinearLayout.VERTICAL);
        root.setLayoutDirection(View.LAYOUT_DIRECTION_RTL); root.setBackgroundColor(Color.WHITE);
        LinearLayout header = new LinearLayout(this); header.setGravity(android.view.Gravity.CENTER_VERTICAL);
        header.setPadding(12,4,12,4); header.setBackgroundColor(Color.rgb(11,37,69));
        TextView title = new TextView(this); title.setText("TeamLano Admin"); title.setTextColor(Color.WHITE);
        title.setTextSize(16); header.addView(title,new LinearLayout.LayoutParams(0, -2, 1));
        Button exit = new Button(this); exit.setText("خروج"); exit.setOnClickListener(v -> logout()); header.addView(exit);
        root.addView(header);
        status = new TextView(this); status.setPadding(12,6,12,6); status.setTextSize(12);
        status.setText(AdminApp.configured() ? "تسجيل الإشعارات بعد الدخول" : "الإشعارات غير مهيّأة في هذه النسخة");
        status.setOnClickListener(v -> {
            permissionAsked = false;
            String url = web == null ? null : web.getUrl();
            if (url != null && allowed(Uri.parse(url)) && Uri.parse(url).getPath().startsWith("/admin")) enablePush();
        });
        root.addView(status);
        web = new WebView(this); root.addView(web,new LinearLayout.LayoutParams(-1,0,1));
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setUserAgentString(settings.getUserAgentString() + " TeamLanoAdmin/1.0");
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false); settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        settings.setSupportMultipleWindows(false);
        CookieManager cm = CookieManager.getInstance(); cm.setAcceptCookie(true); cm.setAcceptThirdPartyCookies(web,false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (!request.isForMainFrame()) return false;
                if (allowed(request.getUrl())) return false;
                Toast.makeText(MainActivity.this, "الرابط خارج لوحة الإدارة", Toast.LENGTH_SHORT).show();
                // If a tenant login attempts redirect to its dashboard, enforce separation.
                if ("teamlano.com".equalsIgnoreCase(request.getUrl().getHost())) logout();
                return true;
            }
            @Override public void doUpdateVisitedHistory(WebView view, String url, boolean reload) {
                super.doUpdateVisitedHistory(view, url, reload);
                if (!"about:blank".equals(url) && !allowed(Uri.parse(url)) && !loggingOut) {
                    view.stopLoading();
                    logout();
                }
            }
            @Override public void onPageFinished(WebView view, String url) {
                Uri uri = Uri.parse(url);
                if (!allowed(uri) || loggingOut) return;
                if (uri.getPath().equals("/admin") || uri.getPath().startsWith("/admin/")) enablePush();
                else {
                    PushRegistration.disable(MainActivity.this);
                    showStatus(AdminApp.configured() ? "سجّل دخول الإدارة لتفعيل الإشعارات" : "الإشعارات غير مهيّأة");
                }
            }
        });
        // API 35 enforces edge-to-edge; protect the native header and bottom of the dashboard.
        if (Build.VERSION.SDK_INT >= 35) {
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets safe = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                return insets;
            });
        }
        setContentView(root);
        if (saved == null) web.loadUrl(HOME); else { if (web.restoreState(saved)==null) web.loadUrl(HOME); }
    }
    private void logout() {
        if (loggingOut) return;
        loggingOut = true;
        PushRegistration.disable(this); showStatus("جاري تسجيل الخروج");
        PushRegistration.logout(this, () -> runOnUiThread(() -> {
            CookieManager.getInstance().removeAllCookies(removed -> {
                CookieManager.getInstance().flush(); web.clearCache(true); web.clearHistory();
                loggingOut = false; if (!isFinishing() && !isDestroyed()) web.loadUrl(HOME);
            });
        }));
    }
    @Override protected void onNewIntent(Intent intent) { super.onNewIntent(intent); if (!loggingOut) web.loadUrl(HOME); }
    @Override protected void onResume() {
        super.onResume();
        if (web != null && web.getUrl() != null && allowed(Uri.parse(web.getUrl())) && Uri.parse(web.getUrl()).getPath().startsWith("/admin")) enablePush();
    }
    @Override protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }
    @Override public void onBackPressed() {
        if (web.canGoBack()) web.goBack(); else super.onBackPressed();
    }
}
