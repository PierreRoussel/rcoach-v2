package com.rcoach.app.wear

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.SystemClock
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.wear.ongoing.OngoingActivity
import androidx.wear.ongoing.Status
import org.json.JSONObject
import java.time.Instant

/**
 * Ongoing Activity de la séance (Wear App Quality WO-V4) : tant qu'une séance est en cours,
 * une notification persistante porte l'indicateur du cadran et l'entrée « Récents », et ramène
 * à l'app d'un appui. Pilotée par les snapshots du téléphone — y compris app fermée, via
 * [WearWorkoutDataService] — et retirée dès que la séance se termine.
 */
object WearOngoingSession {
    private const val TAG = "RCoachWear"
    private const val CHANNEL_ID = "rcoach_workout_ongoing"
    private const val NOTIFICATION_ID = 4201

    /** Dernier état publié (séance + titre) : évite de republier à chaque snapshot (toutes les 10 s). */
    private var shownKey: String? = null

    fun handleSnapshot(context: Context, snapshot: JSONObject) {
        val appContext = context.applicationContext
        val sessionId = snapshot.optString("sessionId", "")
        if (sessionId.isBlank()) {
            cancel(appContext)
            return
        }
        val title = snapshot.optString("title", "")
            .ifBlank { appContext.getString(R.string.wear_default_session_title) }
        show(appContext, sessionId, title)
    }

    /** `false` tant que l'utilisateur n'a pas autorisé les notifications (Wear OS 4+). */
    fun canPost(context: Context): Boolean {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            return false
        }
        return NotificationManagerCompat.from(context).areNotificationsEnabled()
    }

    /** Début de séance sur l'horloge monotone (chronomètre des Récents) ; l'identifiant de séance est sa date ISO. */
    internal fun stopwatchStart(sessionId: String, nowWallMs: Long, nowElapsedMs: Long): Long? {
        val startedAtMs = try {
            Instant.parse(sessionId).toEpochMilli()
        } catch (_: Exception) {
            return null
        }
        val elapsed = nowWallMs - startedAtMs
        if (elapsed < 0) return null
        return nowElapsedMs - elapsed
    }

    private fun show(context: Context, sessionId: String, title: String) {
        val key = "$sessionId|$title"
        if (key == shownKey) return
        if (!canPost(context)) return

        try {
            ensureChannel(context)
            val touchIntent = PendingIntent.getActivity(
                context,
                0,
                Intent(context, MainActivity::class.java).apply {
                    flags = Intent.FLAG_ACTIVITY_SINGLE_TOP
                },
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
            val builder = NotificationCompat.Builder(context, CHANNEL_ID)
                .setContentTitle(context.getString(R.string.wear_ongoing_title))
                .setContentText(title)
                .setSmallIcon(R.drawable.ic_stat_rcoach)
                .setCategory(NotificationCompat.CATEGORY_WORKOUT)
                .setContentIntent(touchIntent)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOnlyAlertOnce(true)
                .setSilent(true)
                .setOngoing(true)

            val start = stopwatchStart(sessionId, System.currentTimeMillis(), SystemClock.elapsedRealtime())
            val status = if (start != null) {
                Status.Builder()
                    .addTemplate("#title# · #time#")
                    .addPart("title", Status.TextPart(title))
                    .addPart("time", Status.StopwatchPart(start))
                    .build()
            } else {
                Status.Builder().addTemplate(title).build()
            }

            OngoingActivity.Builder(context, NOTIFICATION_ID, builder)
                .setStaticIcon(R.drawable.ic_stat_rcoach)
                .setTouchIntent(touchIntent)
                .setStatus(status)
                .build()
                .apply(context)

            NotificationManagerCompat.from(context).notify(NOTIFICATION_ID, builder.build())
            shownKey = key
        } catch (error: Exception) {
            // Jamais bloquant : la séance reste utilisable sans indicateur.
            Log.w(TAG, "Ongoing Activity non publiée", error)
        } catch (error: LinkageError) {
            // Erreur de liaison du code minifié (non couverte par Exception) : même repli.
            Log.e(TAG, "Ongoing Activity indisponible", error)
        }
    }

    private fun cancel(context: Context) {
        shownKey = null
        NotificationManagerCompat.from(context).cancel(NOTIFICATION_ID)
    }

    private fun ensureChannel(context: Context) {
        val manager = context.getSystemService(NotificationManager::class.java) ?: return
        if (manager.getNotificationChannel(CHANNEL_ID) != null) return
        manager.createNotificationChannel(
            NotificationChannel(
                CHANNEL_ID,
                context.getString(R.string.wear_ongoing_channel),
                NotificationManager.IMPORTANCE_LOW,
            ),
        )
    }
}
