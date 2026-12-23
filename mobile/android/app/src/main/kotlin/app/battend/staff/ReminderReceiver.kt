package app.battend.staff

import android.app.AlarmManager
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.app.NotificationCompat
import io.flutter.plugin.common.BinaryMessenger
import io.flutter.plugin.common.MethodChannel
import org.json.JSONArray
import org.json.JSONObject

/**
 * Reminders the phone keeps for itself, so they come without internet: before
 * a shift, to clock out, and the employee's own notes. The app hands over the
 * whole list each time; the list is kept so a restart does not lose it.
 */
class ReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != FIRE) {
            // The phone restarted or the app was updated: alarms are gone.
            NotificationChannels.create(context)
            schedule(context, saved(context))
            return
        }
        val open = PendingIntent.getActivity(
            context,
            0,
            Intent(context, MainActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP),
            FLAGS,
        )
        val body = intent.getStringExtra("body")
        val channel =
            if (intent.getBooleanExtra("work", true)) NotificationChannels.WORK else NotificationChannels.NOTEBOOK
        val note = NotificationCompat.Builder(context, channel)
            .setSound(NotificationChannels.sound(context, channel)) // Before Android 8; later the channel decides.
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(intent.getStringExtra("title"))
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(open)
            .build()
        // The same subject replaces itself: "an hour left" takes the place of "two hours left".
        // Android drops it by itself when notifications are not allowed.
        manager(context).notify(intent.getStringExtra("tag"), NOTE, note)
    }

    companion object {
        private const val FIRE = "app.battend.staff.REMIND"
        private const val NOTE = 71
        private const val STORE = "battend_reminders"
        private const val FLAGS = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE

        private fun manager(context: Context) = context.getSystemService(NotificationManager::class.java)

        private fun alarms(context: Context) = context.getSystemService(AlarmManager::class.java)

        private fun prefs(context: Context) = context.getSharedPreferences(STORE, Context.MODE_PRIVATE)

        private fun saved(context: Context) = JSONArray(prefs(context).getString("list", "[]"))

        private fun exact(context: Context) =
            Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarms(context).canScheduleExactAlarms()

        private fun pending(context: Context, index: Int, item: JSONObject?) = PendingIntent.getBroadcast(
            context,
            1000 + index,
            Intent(context, ReminderReceiver::class.java).setAction(FIRE).apply {
                for (key in listOf("title", "body", "tag")) putExtra(key, item?.optString(key))
                putExtra("work", item?.optBoolean("work", true) ?: true)
            },
            FLAGS,
        )

        private fun schedule(context: Context, list: JSONArray) {
            val now = System.currentTimeMillis()
            for (index in 0 until list.length()) {
                val item = list.getJSONObject(index)
                val at = item.getLong("at")
                if (at <= now) continue
                val alarm = pending(context, index, item)
                if (exact(context)) {
                    alarms(context).setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, alarm)
                } else {
                    alarms(context).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, alarm)
                }
            }
        }

        private fun replace(context: Context, list: JSONArray) {
            for (index in 0 until saved(context).length()) alarms(context).cancel(pending(context, index, null))
            prefs(context).edit().putString("list", list.toString()).apply()
            schedule(context, list)
        }

        fun attach(context: Context, messenger: BinaryMessenger) {
            MethodChannel(messenger, "app.battend.staff/reminders").setMethodCallHandler { call, result ->
                try {
                    when (call.method) {
                        "replace" -> {
                            replace(context, JSONArray(call.arguments as String))
                            result.success(null)
                        }
                        "exact" -> result.success(exact(context))
                        "askExact" -> {
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                                context.startActivity(
                                    Intent(
                                        Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                                        Uri.parse("package:${context.packageName}"),
                                    ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                                )
                            }
                            result.success(null)
                        }
                        "sounds" -> {
                            context.startActivity(
                                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                                    Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                                        .putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
                                } else {
                                    Intent(
                                        Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                        Uri.parse("package:${context.packageName}"),
                                    )
                                }.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                            )
                            result.success(null)
                        }
                        else -> result.notImplemented()
                    }
                } catch (error: Exception) {
                    result.error("REMINDERS", error.message, null)
                }
            }
        }
    }
}
