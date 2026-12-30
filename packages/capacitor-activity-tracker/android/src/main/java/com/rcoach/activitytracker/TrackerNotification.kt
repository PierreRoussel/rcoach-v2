package com.rcoach.activitytracker

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.drawable.Icon
import java.util.Locale
import kotlin.math.floor
import kotlin.math.roundToInt

/** Ce qu'on lit d'un coup d'œil sur l'écran verrouillé. On ne termine que dans l'app. */
internal object TrackerNotification {
    const val ID = 7_302
    private const val CHANNEL = "activity_gps"
    private const val BRAND_COLOR = 0xFFFF8868.toInt()

    data class Content(
        val title: String,
        val text: String,
        val label: String,
        val paused: Boolean,
        /** Origine du chrono (epoch ms), seulement quand il tourne. */
        val runningFrom: Long?,
    )

    fun content(session: TrackerSession?, now: Long): Content {
        if (session == null) return Content("RCoach", "", "", paused = true, runningFrom = null)
        val track = session.track
        val active = track.active(now)
        val speed = track.speed(now)
        val text = when {
            session.paused -> "En pause, ${clock(active.toInt())}"
            track.lastFixAt == null -> "Recherche du GPS"
            track.lost(now) -> "Signal perdu, la durée continue"
            speed == null -> ""
            session.config.speedInKmh -> String.format(Locale.FRANCE, "%.1f km/h", speed * 3.6)
            else -> "Allure ${clock((1_000 / speed / 5).roundToInt() * 5)} /km"
        }
        val step = session.step?.name?.takeIf { it.isNotEmpty() }
        return Content(
            title = "${kilometers(track.meters)} km",
            text = listOfNotNull(step, text.ifEmpty { null }).joinToString(" · "),
            label = "${session.config.title}, GPS",
            paused = session.paused,
            // Arrondi : sinon la notification change à chaque lecture.
            runningFrom = if (session.paused) null else ((now - active * 1_000) / 1_000).roundToLongSeconds(),
        )
    }

    private fun Double.roundToLongSeconds() = Math.round(this) * 1_000

    private fun kilometers(meters: Double) = String.format(Locale.FRANCE, "%.2f", floor(meters / 10) / 100)

    private fun clock(seconds: Int): String {
        val hours = seconds / 3_600
        val minutes = seconds / 60 % 60
        return if (hours > 0) String.format(Locale.FRANCE, "%d:%02d:%02d", hours, minutes, seconds % 60)
        else String.format(Locale.FRANCE, "%d:%02d", minutes, seconds % 60)
    }

    fun build(context: Context, content: Content): Notification {
        context.service<NotificationManager>().createNotificationChannel(
            NotificationChannel(CHANNEL, "Séance en GPS", NotificationManager.IMPORTANCE_LOW).apply {
                description = "Distance, durée et allure pendant une séance mesurée par GPS."
                setShowBadge(false)
            },
        )
        val builder = Notification.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_activity_tracker)
            .setContentTitle(content.title)
            .setContentText(content.text)
            .setSubText(content.label)
            .setColor(BRAND_COLOR)
            .setCategory(Notification.CATEGORY_STATUS)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setShowWhen(content.runningFrom != null)
            .setContentIntent(openIntent(context))
        content.runningFrom?.let { builder.setWhen(it).setUsesChronometer(true) }
        if (content.label.isNotEmpty()) {
            val (label, action) =
                if (content.paused) "Reprendre" to TrackerActionReceiver.RESUME else "Pause" to TrackerActionReceiver.PAUSE
            builder.addAction(
                Notification.Action.Builder(null as Icon?, label, actionIntent(context, action)).build(),
            )
        }
        return builder.build()
    }

    private fun openIntent(context: Context): PendingIntent? =
        context.packageManager.getLaunchIntentForPackage(context.packageName)?.let {
            PendingIntent.getActivity(context, ID, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        }

    private fun actionIntent(context: Context, action: String): PendingIntent = PendingIntent.getBroadcast(
        context,
        0,
        Intent(context, TrackerActionReceiver::class.java).setAction(action),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
}
