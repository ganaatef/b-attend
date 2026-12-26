package app.teamlano.admin;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

public final class PlatformMessagingService extends FirebaseMessagingService {
    @Override public void onNewToken(String token) {
        // Never register before a platform session has been confirmed.
        if (PushRegistration.active(this)) PushRegistration.refresh(this, ignored -> {});
    }
    @Override public void onMessageReceived(RemoteMessage message) {
        // A data-only message lets the app discard stale pushes after logout,
        // including when the app is closed. No names, amounts, IDs or URLs.
        if (!"platform_update".equals(message.getData().get("kind")) || !PushRegistration.active(this)) return;
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return;
        PendingIntent open = PendingIntent.getActivity(this, 0,
            new Intent(this, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification notification = new Notification.Builder(this, AdminApp.CHANNEL)
            .setSmallIcon(app.teamlano.admin.R.drawable.ic_admin_notification)
            .setContentTitle("TeamLano Admin")
            .setContentText("لديك تحديث جديد. افتح التطبيق للاطلاع عليه.")
            .setVisibility(Notification.VISIBILITY_SECRET)
            .setContentIntent(open).setAutoCancel(true).build();
        getSystemService(NotificationManager.class).notify(1, notification);
    }
}
