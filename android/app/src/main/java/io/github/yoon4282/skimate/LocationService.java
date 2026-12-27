package io.github.yoon4282.skimate;

import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.location.LocationRequest;
import android.os.Build;
import android.os.Bundle;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.util.Log;

/** 화면이 꺼져도 GPS 를 계속 받는 서비스. 도는 동안 상단에 알림이 떠 있다. */
public class LocationService extends Service implements LocationListener {
    interface Listener {
        void onLocation(Location location);

        void onStatus(String status);
    }

    /** 화면(MainActivity)과 같은 프로세스에서만 쓴다 */
    static Listener listener;

    private static final String TAG = "SkiMate";
    private static final int NOTIFICATION_ID = 1;
    private static final long INTERVAL_MS = 1000;

    private LocationManager manager;
    private PowerManager.WakeLock wakeLock;
    private boolean started;

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                startForeground(NOTIFICATION_ID, notification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
            } else {
                startForeground(NOTIFICATION_ID, notification());
            }
            if (!started) begin();
            started = true;
        } catch (SecurityException | IllegalStateException e) { // 권한이 없거나 백그라운드에서 시작을 막은 경우
            Log.e(TAG, "위치 서비스를 시작하지 못함", e);
            report("denied");
            stopSelf();
        }
        return START_NOT_STICKY; // 화면 없이 서비스만 되살아나도 할 일이 없다
    }

    /** 권한은 MainActivity 가 확인하고 부르며, 그 사이 취소되면 onStartCommand 에서 처리한다 */
    @SuppressLint("MissingPermission")
    private void begin() {
        manager = getSystemService(LocationManager.class);
        if (Build.VERSION.SDK_INT >= 31 && manager.hasProvider(LocationManager.FUSED_PROVIDER)) {
            LocationRequest request = new LocationRequest.Builder(INTERVAL_MS)
                .setQuality(LocationRequest.QUALITY_HIGH_ACCURACY)
                .setMinUpdateIntervalMillis(INTERVAL_MS / 2)
                .build();
            manager.requestLocationUpdates(LocationManager.FUSED_PROVIDER, request, getMainExecutor(), this);
        } else {
            manager.requestLocationUpdates(LocationManager.GPS_PROVIDER, INTERVAL_MS, 0, this, Looper.getMainLooper());
        }
        wakeLock = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "SkiMate:location");
        wakeLock.acquire(12 * 60 * 60 * 1000L);
        if (Build.VERSION.SDK_INT >= 28 && !manager.isLocationEnabled()) report("off");
    }

    private Notification notification() {
        PendingIntent open = PendingIntent.getActivity(
            this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Builder(this, MainActivity.CHANNEL_TRACKING)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle("스키메이트 위치 사용 중")
            .setContentText("화면을 꺼도 계속됩니다. 끝나면 앱에서 방을 나가주세요.")
            .setContentIntent(open)
            .setOngoing(true)
            .build();
    }

    private void report(String status) {
        if (listener != null) listener.onStatus(status);
    }

    @Override
    public void onLocationChanged(Location location) {
        if (listener != null) listener.onLocation(location);
    }

    @Override
    public void onProviderEnabled(String provider) {
        report("searching");
    }

    @Override
    public void onProviderDisabled(String provider) {
        report("off");
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onStatusChanged(String provider, int status, Bundle extras) {
        // 안드로이드 10 이하에서 구현이 없으면 앱이 종료된다
    }

    /** 최근 앱 목록에서 밀어 없애면 공유도 끝낸다 */
    @Override
    public void onTaskRemoved(Intent rootIntent) {
        stopSelf();
    }

    @Override
    public void onDestroy() {
        if (manager != null) manager.removeUpdates(this);
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    static void start(Context context) {
        context.startForegroundService(new Intent(context, LocationService.class));
    }

    static void stop(Context context) {
        context.stopService(new Intent(context, LocationService.class));
        context.getSystemService(NotificationManager.class).cancel(NOTIFICATION_ID);
    }
}
