package app.battend.staff

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.ContentResolver
import android.content.Context
import android.media.AudioAttributes
import android.net.Uri
import android.os.Build

/**
 * One channel per kind of notification, each with its own sound. The person
 * can change or silence each one in the phone's settings. Android fixes a
 * channel's sound once it is created: a new sound needs a new id.
 */
object NotificationChannels {
    const val WORK = "b_attend_work"

    /** Named by the server in every push (src/lib/notifications/push.ts) and in the manifest. */
    const val REQUESTS = "b_attend_requests"
    const val NOTEBOOK = "b_attend_notebook"

    fun create(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val arabic = context.resources.configuration.locales[0].language == "ar"
        val manager = context.getSystemService(NotificationManager::class.java)
        val audio = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build()
        for ((id, name) in listOf(
            WORK to if (arabic) "مواعيد العمل" else "Work times",
            REQUESTS to if (arabic) "الطلبات والموافقات" else "Requests and approvals",
            NOTEBOOK to if (arabic) "المفكرة الشخصية" else "Personal notebook",
        )) {
            val channel = NotificationChannel(id, name, NotificationManager.IMPORTANCE_HIGH)
            channel.setSound(sound(context, id), audio)
            channel.enableVibration(true)
            manager.createNotificationChannel(channel)
        }
        // The single channel of versions before 1.0.20.
        manager.deleteNotificationChannel("b_attend_updates")
    }

    fun sound(context: Context, id: String): Uri {
        val file = when (id) {
            WORK -> "work_reminder"
            NOTEBOOK -> "notebook_note"
            else -> "request_update"
        }
        return Uri.parse("${ContentResolver.SCHEME_ANDROID_RESOURCE}://${context.packageName}/raw/$file")
    }
}
