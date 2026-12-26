package app.teamlano.admin;

import android.app.Application;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Notification;
import android.os.Build;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;

public final class AdminApp extends Application {
    static final String CHANNEL = "teamlano_platform_updates";
    static boolean configured() {
        return !BuildConfig.FIREBASE_APP_ID.isEmpty() && !BuildConfig.FIREBASE_API_KEY.isEmpty()
            && !BuildConfig.FIREBASE_SENDER_ID.isEmpty() && !BuildConfig.FIREBASE_PROJECT_ID.isEmpty();
    }
    @Override public void onCreate() {
        super.onCreate();
        if (configured() && FirebaseApp.getApps(this).isEmpty()) {
            FirebaseApp.initializeApp(this, new FirebaseOptions.Builder()
                .setApplicationId(BuildConfig.FIREBASE_APP_ID)
                .setApiKey(BuildConfig.FIREBASE_API_KEY)
                .setGcmSenderId(BuildConfig.FIREBASE_SENDER_ID)
                .setProjectId(BuildConfig.FIREBASE_PROJECT_ID).build());
        }
        NotificationChannel channel = new NotificationChannel(CHANNEL, "TeamLano Admin", NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription("Platform updates"); channel.setLockscreenVisibility(Notification.VISIBILITY_SECRET);
        getSystemService(NotificationManager.class).createNotificationChannel(channel);
    }
}
