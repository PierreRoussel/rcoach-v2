package com.rcoach.sessionnotification

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.SystemClock
import android.widget.RemoteViews
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat

internal object SessionNotifications {
    const val ID = 7_301
    const val EXTRA_OPEN = "com.rcoach.sessionnotification.OPEN"
    private const val CHANNEL_SESSION = "workout_session"
    private const val CHANNEL_REST = "workout_rest_end"
    private const val PROMOTED_EXTRA = "android.requestPromotedOngoing"

    /** Corail de la marque (`--accent-fill`). */
    private const val BRAND_COLOR = 0xFFFF8868.toInt()

    /** Séance oubliée : la notification finit par partir d'elle-même. */
    private const val STALE_AFTER_MS = 4 * 60 * 60 * 1000L

    private fun manager(context: Context) = context.getSystemService(NotificationManager::class.java)

    fun enabled(context: Context) = NotificationManagerCompat.from(context).areNotificationsEnabled()

    fun cancel(context: Context) = manager(context).cancel(ID)

    fun post(context: Context, state: SessionState, alert: Boolean) =
        manager(context).notify(ID, build(context, state, alert))

    fun build(context: Context, state: SessionState, alert: Boolean): Notification {
        createChannels(context)
        val step = state.current
        val title: String
        val text: String
        var action: String? = null
        when (state.phase) {
            Phase.READY -> {
                title = step?.title ?: state.title
                text = (if (state.restOver) "Repos terminé · " else "") + (step?.detail ?: "")
                action = step?.holdSeconds?.let { "Démarrer ($it s)" } ?: "Valider la série"
            }
            Phase.REST -> {
                title = "Repos"
                text = step?.let { "Ensuite : ${it.title} · ${it.detail}" } ?: ""
                action = "Passer le repos"
            }
            Phase.HOLD -> {
                title = step?.title ?: state.title
                text = step?.detail ?: ""
                action = "Terminer la série"
            }
            Phase.DONE -> {
                title = "Toutes les séries sont faites"
                text = "Ouvrez RCoach pour terminer la séance"
            }
            Phase.INFO -> {
                title = state.title
                text = state.infoText ?: ""
            }
        }

        val builder = NotificationCompat.Builder(context, if (alert) CHANNEL_REST else CHANNEL_SESSION)
            .setSmallIcon(R.drawable.ic_session_notification)
            .setContentTitle(title)
            .setContentText(text)
            .setSubText(if (state.phase == Phase.INFO) null else state.title)
            .setOngoing(true)
            .setOnlyAlertOnce(!alert)
            .setSilent(!alert)
            .setShowWhen(false)
            .setColor(BRAND_COLOR)
            // Fin de minuteur : « alarme », sinon Android 15+ baisse le son des alertes répétées.
            .setCategory(if (alert) NotificationCompat.CATEGORY_ALARM else NotificationCompat.CATEGORY_WORKOUT)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            // Avant Android 8 le canal n'existe pas ; ici elle ne sert qu'au tri.
            .setPriority(if (alert) NotificationCompat.PRIORITY_HIGH else NotificationCompat.PRIORITY_DEFAULT)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .setContentIntent(openIntent(context))
            .setTimeoutAfter(STALE_AFTER_MS)
        if (action != null) builder.addAction(0, action, actionIntent(context, state.key))

        val endsAt = state.timerEndsAt
        val promoted = canPromote(context)
        // Android 16+ : « Live Update », décompte dans la puce de la barre d'état. Incompatible
        // avec une vue personnalisée, réservée aux versions précédentes (grand décompte).
        if (promoted) builder.extras.putBoolean(PROMOTED_EXTRA, true)
        if (endsAt != null) {
            builder.setWhen(endsAt).setShowWhen(true).setUsesChronometer(true).setChronometerCountDown(true)
            if (!promoted) {
                val view = RemoteViews(context.packageName, R.layout.session_notification_timer)
                view.setTextViewText(R.id.session_title, title)
                view.setTextViewText(R.id.session_text, text)
                val base = SystemClock.elapsedRealtime() + (endsAt - System.currentTimeMillis())
                view.setChronometer(R.id.session_timer, base, null, true)
                view.setChronometerCountDown(R.id.session_timer, true)
                builder.setUsesChronometer(false).setShowWhen(false)
                    .setStyle(NotificationCompat.DecoratedCustomViewStyle())
                    .setCustomContentView(view)
                    .setCustomBigContentView(view)
            }
        }
        return builder.build()
    }

    /** `canPostPromotedNotifications` (API 36) : par réflexion, absente du SDK de compilation 36.0. */
    private fun canPromote(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < 36) return false
        return try {
            NotificationManager::class.java.getMethod("canPostPromotedNotifications")
                .invoke(manager(context)) as Boolean
        } catch (_: Exception) {
            false
        }
    }

    private fun openIntent(context: Context): PendingIntent? {
        val launch = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return null
        launch.putExtra(EXTRA_OPEN, true)
        return PendingIntent.getActivity(
            context,
            ID,
            launch,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }

    private fun actionIntent(context: Context, key: String): PendingIntent {
        // L'état visé est dans l'URI : deux états donnent deux PendingIntent distincts.
        val intent = Intent(context, SessionActionReceiver::class.java)
            .setAction(SessionActionReceiver.ACTION_BUTTON)
            .setData(Uri.fromParts("rcoach-session", key, null))
        return PendingIntent.getBroadcast(
            context,
            0,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }

    private fun createChannels(context: Context) {
        val session = NotificationChannel(
            CHANNEL_SESSION,
            "Séance en cours",
            NotificationManager.IMPORTANCE_DEFAULT,
        ).apply {
            description = "Exercice en cours et temps de repos quand vous quittez RCoach."
            setSound(null, null)
            enableVibration(false)
            setShowBadge(false)
        }
        val rest = NotificationChannel(
            CHANNEL_REST,
            "Fin du repos",
            NotificationManager.IMPORTANCE_HIGH,
        ).apply {
            description = "Vous prévient quand le temps de repos est écoulé."
            enableVibration(true)
            vibrationPattern = longArrayOf(0, 250, 150, 250)
            setShowBadge(false)
        }
        manager(context).createNotificationChannels(listOf(session, rest))
    }
}
