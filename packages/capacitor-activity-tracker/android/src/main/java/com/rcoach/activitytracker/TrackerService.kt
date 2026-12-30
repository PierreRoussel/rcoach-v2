package com.rcoach.activitytracker

import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.location.Location
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.util.Log

/** Reçoit les positions tant que la séance dure, écran verrouillé ou app fermée. */
class TrackerService : Service() {
    private val handler = Handler(Looper.getMainLooper())
    private lateinit var positions: Positions
    private lateinit var cues: TrackerCues
    private var wakeLock: PowerManager.WakeLock? = null
    private var shown: TrackerNotification.Content? = null
    private var shownAt = 0L

    private val tick = object : Runnable {
        override fun run() {
            val session = Tracker.session ?: return
            val now = System.currentTimeMillis()
            if (!session.paused && session.track.active(now) >= MAX_ACTIVE_SECONDS) {
                // Séance oubliée : on ne vide pas la batterie toute la nuit.
                Tracker.setPaused(true, now, "n")
                return
            }
            cues.play(session.tick(now), Tracker.appVisible)
            notify(session, now)
            Tracker.showOnWatch(this@TrackerService, now)
            if (!session.paused) handler.postDelayed(this, 1_000)
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        positions = Positions(this, ::onPosition)
        cues = TrackerCues(this)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val session = Tracker.session
        // Toujours passer au premier plan, même s'il n'y a plus rien à suivre : Android l'exige.
        val content = TrackerNotification.content(session, System.currentTimeMillis())
        try {
            val notification = TrackerNotification.build(this, content)
            if (Build.VERSION.SDK_INT >= 29) {
                startForeground(TrackerNotification.ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
            } else {
                startForeground(TrackerNotification.ID, notification)
            }
        } catch (error: Exception) {
            // Autorisation retirée ou app en arrière-plan : la séance continue sans GPS.
            Log.w(TAG, "service refusé", error)
            stopSelf()
            return START_NOT_STICKY
        }
        instance = this
        if (session == null) stopNow() else sync()
        return START_NOT_STICKY
    }

    /** Met l'écoute, le réveil et la notification au niveau de la séance. */
    private fun sync() {
        val session = Tracker.session ?: return stopNow()
        handler.removeCallbacks(tick)
        if (session.paused) {
            positions.stop()
            releaseWakeLock()
        } else {
            positions.start()
            if (wakeLock == null) {
                wakeLock = service<PowerManager>()
                    .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "rcoach:gps")
                    .apply { acquire(MAX_ACTIVE_SECONDS * 1_000L) }
            }
        }
        shown = null
        handler.post(tick)
    }

    private fun onPosition(location: Location) {
        val session = Tracker.session ?: return
        val accuracy = if (location.hasAccuracy()) location.accuracy else return
        val at = Positions.timeOf(location)
        cues.play(session.fix(at, location.latitude, location.longitude, accuracy), Tracker.appVisible)
        Tracker.plugin?.emitUpdate()
    }

    private fun notify(session: TrackerSession, now: Long) {
        val content = TrackerNotification.content(session, now)
        if (content == shown || (shown != null && now - shownAt < NOTIFY_EVERY_MS)) return
        shown = content
        shownAt = now
        service<NotificationManager>()
            .notify(TrackerNotification.ID, TrackerNotification.build(this, content))
    }

    private fun stopNow() {
        handler.removeCallbacks(tick)
        positions.stop()
        releaseWakeLock()
        stopForeground(STOP_FOREGROUND_REMOVE)
        instance = null
        stopSelf()
    }

    override fun onDestroy() {
        handler.removeCallbacks(tick)
        positions.stop()
        cues.release()
        releaseWakeLock()
        if (instance === this) instance = null
        super.onDestroy()
    }

    private fun releaseWakeLock() {
        wakeLock?.let { if (it.isHeld) it.release() }
        wakeLock = null
    }

    companion object {
        private const val TAG = "ActivityTracker"
        private const val NOTIFY_EVERY_MS = 4_000L
        private const val MAX_ACTIVE_SECONDS = 12 * 3_600

        private var instance: TrackerService? = null

        fun start(context: Context) {
            instance?.let { return it.sync() }
            try {
                context.startForegroundService(Intent(context, TrackerService::class.java))
            } catch (error: Exception) {
                Log.w(TAG, "service non démarré", error)
            }
        }

        fun refresh() {
            instance?.sync()
        }

        /** Service demandé mais pas encore démarré : `onStartCommand` verra qu'il n'a rien à suivre. */
        fun stop(context: Context) {
            instance?.stopNow()
            context.service<NotificationManager>().cancel(TrackerNotification.ID)
        }
    }
}
