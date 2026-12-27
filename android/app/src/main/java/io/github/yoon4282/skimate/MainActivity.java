package io.github.yoon4282.skimate;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Insets;
import android.location.Location;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.Settings;
import android.util.Log;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import org.json.JSONException;
import org.json.JSONObject;

/** 배포된 웹앱을 띄우고, 웹앱이 부르는 안드로이드 기능(src/lib/native.js)을 제공한다. */
public class MainActivity extends Activity implements LocationService.Listener {
    static final String CHANNEL_TRACKING = "tracking";
    private static final String CHANNEL_MESSAGES = "messages";
    private static final String CHANNEL_URGENT = "urgent";

    private static final String TAG = "SkiMate";
    private static final String ORIGIN = "https://yoon4282.github.io";
    private static final String HOME = ORIGIN + "/ski-mate/";
    private static final int REQUEST_LOCATION = 1;
    private static final int MESSAGE_NOTIFICATION_ID = 2;

    /** 열려 있는 창이 있으면 닫고 true. 없으면 false → 앱을 뒤로 보낸다 */
    private static final String BACK_SCRIPT =
        "(()=>{const d=[...document.querySelectorAll('dialog[open]')].pop();"
        + "if(!d)return false;d.dispatchEvent(new Event('cancel',{cancelable:true}));return true})()";

    private static final String ERROR_PAGE =
        "<meta name=viewport content='width=device-width'><body style='margin:0;min-height:100vh;display:grid;"
        + "place-content:center;gap:24px;padding:24px;box-sizing:border-box;background:#05080f;color:#fff;"
        + "font:700 20px/1.5 sans-serif;text-align:center;word-break:keep-all'><p>스키메이트를 불러오지 못했어요.<br>"
        + "인터넷 연결을 확인하고 다시 시도해주세요.</p><a href='" + HOME + "' style='padding:20px;border-radius:20px;"
        + "background:#facc15;color:#000;font-size:24px;text-decoration:none'>다시 시도</a>";

    private BackgroundWebView web;
    private JavaScriptReplyProxy page; // 현재 열린 페이지로 보내는 통로
    private boolean active;
    private boolean wantsLocation;

    @Override
    @SuppressLint("SetJavaScriptEnabled")
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        createChannels();
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            WebView.setWebContentsDebuggingEnabled(true);
        }

        web = new BackgroundWebView(this);
        web.setBackgroundColor(getColor(R.color.night));
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setTextZoom(100);
        settings.setUserAgentString(settings.getUserAgentString() + " SkiMateApp/1.0");
        web.setWebViewClient(new Client());
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            // 우리 사이트에서만 안드로이드 기능을 부를 수 있다
            WebViewCompat.addWebMessageListener(web, "SkiMateApp", Set.of(ORIGIN), (view, message, origin, mainFrame, reply) -> {
                if (!mainFrame) return;
                page = reply;
                try {
                    onPageMessage(new JSONObject(message.getData()));
                } catch (JSONException e) {
                    Log.e(TAG, "알 수 없는 요청", e);
                }
            });
        }

        // 상태 표시줄·내비게이션 바·키보드가 화면을 가리지 않게 여백을 둔다
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.night));
        root.addView(web);
        if (Build.VERSION.SDK_INT >= 30) {
            root.setOnApplyWindowInsetsListener((View v, WindowInsets insets) -> {
                Insets i = insets.getInsets(
                    WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(root);

        LocationService.listener = this;
        web.loadUrl(HOME);
    }

    private void createChannels() {
        NotificationChannel tracking =
            new NotificationChannel(CHANNEL_TRACKING, "위치 사용 표시", NotificationManager.IMPORTANCE_LOW);
        NotificationChannel messages =
            new NotificationChannel(CHANNEL_MESSAGES, "친구 메시지", NotificationManager.IMPORTANCE_HIGH);
        messages.enableVibration(true);
        NotificationChannel urgent =
            new NotificationChannel(CHANNEL_URGENT, "긴급 메시지", NotificationManager.IMPORTANCE_HIGH);
        urgent.setVibrationPattern(new long[] {0, 500, 200, 500, 200, 500, 200, 500});
        getSystemService(NotificationManager.class).createNotificationChannels(List.of(tracking, messages, urgent));
    }

    // ── 웹앱 → 안드로이드 ─────────────────────────────

    private void onPageMessage(JSONObject message) {
        switch (message.optString("type")) {
            case "hello":
                send("active", "active", active);
                break;
            case "startLocation":
                wantsLocation = true;
                startLocation(true);
                break;
            case "stopLocation":
                wantsLocation = false;
                LocationService.stop(this);
                break;
            case "share":
                Intent send = new Intent(Intent.ACTION_SEND)
                    .setType("text/plain")
                    .putExtra(Intent.EXTRA_TEXT, message.optString("text"));
                startActivity(Intent.createChooser(send, "친구 초대"));
                break;
            case "notify":
                if (!active) showMessage(message);
                break;
            default:
                break; // 이전 버전 앱이 모르는 요청은 무시한다
        }
    }

    private void startLocation(boolean ask) {
        if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            if (!ask) {
                onStatus("denied");
                return;
            }
            List<String> permissions = new ArrayList<>();
            permissions.add(Manifest.permission.ACCESS_FINE_LOCATION);
            permissions.add(Manifest.permission.ACCESS_COARSE_LOCATION);
            if (Build.VERSION.SDK_INT >= 33) permissions.add(Manifest.permission.POST_NOTIFICATIONS);
            requestPermissions(permissions.toArray(new String[0]), REQUEST_LOCATION);
            return;
        }
        try {
            LocationService.start(this);
        } catch (RuntimeException e) { // 화면이 꺼진 상태에서는 새로 시작할 수 없다. onStart 에서 다시 시도한다.
            Log.e(TAG, "위치 서비스를 시작하지 못함", e);
            return;
        }
        askBatteryExemption();
    }

    /** 제조사 절전 기능이 서비스를 멈추지 않도록 처음 한 번만 묻는다 */
    @SuppressLint("BatteryLife")
    private void askBatteryExemption() {
        SharedPreferences prefs = getPreferences(MODE_PRIVATE);
        if (prefs.getBoolean("askedBattery", false)
            || getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(getPackageName())) return;
        prefs.edit().putBoolean("askedBattery", true).apply();
        try {
            startActivity(new Intent(
                Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName())));
        } catch (ActivityNotFoundException e) {
            Log.w(TAG, "절전 예외 화면 없음");
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        if (code == REQUEST_LOCATION && wantsLocation) startLocation(false);
    }

    private void showMessage(JSONObject message) {
        boolean urgent = message.optBoolean("urgent");
        PendingIntent open = PendingIntent.getActivity(
            this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        Notification notification = new Notification.Builder(this, urgent ? CHANNEL_URGENT : CHANNEL_MESSAGES)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(message.optString("title"))
            .setContentText(message.optString("body"))
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setAutoCancel(true)
            .setContentIntent(open)
            .build();
        // 사람마다 하나씩 남긴다
        getSystemService(NotificationManager.class)
            .notify(message.optString("from"), MESSAGE_NOTIFICATION_ID, notification);
    }

    // ── 안드로이드 → 웹앱 ─────────────────────────────

    private void send(JSONObject message) {
        if (page != null) page.postMessage(message.toString());
    }

    private void send(String type, String key, Object value) {
        try {
            send(new JSONObject().put("type", type).put(key, value));
        } catch (JSONException e) {
            throw new IllegalStateException(e);
        }
    }

    @Override
    public void onLocation(Location l) {
        try {
            send(new JSONObject()
                .put("type", "location")
                .put("lat", l.getLatitude())
                .put("lng", l.getLongitude())
                .put("accuracy", l.hasAccuracy() ? l.getAccuracy() : 9999)
                .put("speed", l.hasSpeed() ? l.getSpeed() : JSONObject.NULL)
                .put("time", l.getTime()));
        } catch (JSONException e) {
            Log.e(TAG, "잘못된 위치", e);
        }
    }

    @Override
    public void onStatus(String status) {
        send("gps", "status", status);
    }

    @Override
    protected void onStart() {
        super.onStart();
        active = true;
        send("active", "active", true);
        // 권한을 설정에서 켜고 돌아왔거나, 화면이 꺼진 동안 시작하지 못한 경우
        if (wantsLocation && checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
            startLocation(false);
        }
    }

    @Override
    protected void onStop() {
        active = false;
        send("active", "active", false);
        super.onStop();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        web.evaluateJavascript(BACK_SCRIPT, (handled) -> {
            if (!"true".equals(handled)) moveTaskToBack(true);
        });
    }

    @Override
    protected void onDestroy() {
        if (LocationService.listener == this) LocationService.listener = null;
        LocationService.stop(this);
        page = null;
        web.destroy();
        super.onDestroy();
    }

    private class Client extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (uri.toString().startsWith(HOME)) return false;
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, uri));
            } catch (ActivityNotFoundException e) {
                Log.w(TAG, "열 수 있는 앱 없음: " + uri.getScheme());
            }
            return true;
        }

        @Override
        public void onPageStarted(WebView view, String url, Bitmap favicon) {
            // 새로 열린 페이지가 필요하면 다시 요청한다
            page = null;
            wantsLocation = false;
            LocationService.stop(MainActivity.this);
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request.isForMainFrame()) view.loadDataWithBaseURL(null, ERROR_PAGE, "text/html", "utf-8", null);
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            recreate();
            return true;
        }
    }
}
