package app.battend.staff

import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build
import android.provider.Settings
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        createUpdatesChannel()
        ReminderReceiver.attach(applicationContext, flutterEngine.dartExecutor.binaryMessenger)
        PlayIntegrityChannel(applicationContext).attach(flutterEngine.dartExecutor.binaryMessenger)
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "app.battend.staff/device")
            .setMethodCallHandler { call, result ->
                if (call.method == "identity") result.success(deviceIdentity()) else result.notImplemented()
            }
    }

    /**
     * The channel the server names in every push. High importance: a request
     * appears on top of the screen. The person can change it in the settings.
     */
    private fun createUpdatesChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val arabic = resources.configuration.locales[0].language == "ar"
        val channel = NotificationChannel(
            "b_attend_updates",
            if (arabic) "الطلبات والتنبيهات" else "Requests and updates",
            NotificationManager.IMPORTANCE_HIGH,
        )
        getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
    }

    /**
     * ANDROID_ID: stable for this app on this phone, also after reinstalling,
     * and different for every other app. It changes only on a factory reset.
     */
    @SuppressLint("HardwareIds")
    private fun deviceIdentity(): Map<String, String?> = mapOf(
        "id" to Settings.Secure.getString(contentResolver, Settings.Secure.ANDROID_ID),
        "name" to "${Build.MANUFACTURER.replaceFirstChar { it.uppercase() }} ${Build.MODEL}",
    )
}
