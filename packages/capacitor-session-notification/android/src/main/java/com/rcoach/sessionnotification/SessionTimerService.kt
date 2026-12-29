package com.rcoach.sessionnotification

import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.util.Log
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat

/**
 * Garde l'app éveillée le temps du repos pour prévenir à la seconde près. Type `shortService` :
 * 3 minutes au plus sur Android 14+, ensuite `SessionTimer` prend le relais.
 */
class SessionTimerService : Service() {
    private val handler = Handler(Looper.getMainLooper())
    private var wakeLock: PowerManager.WakeLock? = null
    private val fire = Runnable { SessionController.onTimer(applicationContext) }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val state = SessionController.currentIfHidden(this)
        val endsAt = state?.timerEndsAt
        // Toujours passer au premier plan, même s'il n'y a plus rien à faire : Android l'exige
        // après startForegroundService, sinon l'app plante.
        val shown = state ?: PLACEHOLDER
        try {
            ServiceCompat.startForeground(
                this,
                SessionNotifications.ID,
                SessionNotifications.build(this, shown, alert = false),
                ServiceInfo.FOREGROUND_SERVICE_TYPE_SHORT_SERVICE,
            )
        } catch (error: Exception) {
            Log.w(TAG, "service refusé, l'alarme prend le relais", error)
            stopSelf()
            return START_NOT_STICKY
        }
        instance = this
        if (endsAt == null) {
            stop(keepNotification = state != null)
            return START_NOT_STICKY
        }
        val remaining = (endsAt - System.currentTimeMillis()).coerceAtLeast(0)
        releaseWakeLock()
        wakeLock = getSystemService(PowerManager::class.java)
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "rcoach:rest")
            .apply { acquire(minOf(remaining, MAX_RUN_MS) + 2_000) }
        handler.removeCallbacks(fire)
        handler.postDelayed(fire, remaining)
        return START_NOT_STICKY
    }

    /** Android 14+ : 3 minutes écoulées. La notification reste, l'alarme déjà posée finira. */
    override fun onTimeout(startId: Int) = stop(keepNotification = true)

    private fun stop(keepNotification: Boolean) {
        handler.removeCallbacks(fire)
        releaseWakeLock()
        ServiceCompat.stopForeground(
            this,
            if (keepNotification) ServiceCompat.STOP_FOREGROUND_DETACH else ServiceCompat.STOP_FOREGROUND_REMOVE,
        )
        instance = null
        stopSelf()
    }

    override fun onDestroy() {
        handler.removeCallbacks(fire)
        releaseWakeLock()
        if (instance === this) instance = null
        super.onDestroy()
    }

    private fun releaseWakeLock() {
        wakeLock?.let { if (it.isHeld) it.release() }
        wakeLock = null
    }

    companion object {
        private const val TAG = "SessionNotification"
        private const val MAX_RUN_MS = 10 * 60 * 1000L
        private val PLACEHOLDER = SessionState(
            sessionId = "",
            title = "RCoach",
            phase = Phase.INFO,
            endsAt = null,
            holdSeconds = null,
            infoText = null,
            restOver = false,
            steps = emptyList(),
            events = emptyList(),
            nextEventId = 1,
        )

        @Volatile
        private var instance: SessionTimerService? = null

        fun start(context: Context) {
            try {
                ContextCompat.startForegroundService(context, Intent(context, SessionTimerService::class.java))
            } catch (error: Exception) {
                // Démarrage en arrière-plan refusé : la notification et l'alarme suffisent.
                Log.w(TAG, "service non démarré", error)
            }
        }

        /** Service demandé mais pas encore démarré : `onStartCommand` verra qu'il n'a rien à faire. */
        fun finish() {
            instance?.let { service -> service.handler.post { service.stopIfIdle() } }
        }
    }

    private fun stopIfIdle() {
        if (instance !== this) return
        val state = SessionController.currentIfHidden(this)
        if (state?.timerEndsAt == null) stop(keepNotification = state != null)
    }
}
