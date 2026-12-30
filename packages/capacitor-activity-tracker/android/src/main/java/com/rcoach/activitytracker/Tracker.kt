package com.rcoach.activitytracker

import android.content.Context
import android.os.Handler
import android.os.Looper
import com.rcoach.wearbridge.ActivityCommandQueue
import com.rcoach.wearbridge.WearSnapshotPublisher
import java.io.File

/** Service système toujours présent sur un téléphone. */
internal inline fun <reified T : Any> Context.service(): T = checkNotNull(getSystemService(T::class.java))

/** Séance GPS en cours, partagée par l'app, le service et la notification. Tout passe par le fil principal. */
internal object Tracker {
    var plugin: ActivityTrackerPlugin? = null
    var appVisible = false
    var session: TrackerSession? = null
        private set

    private val main = Handler(Looper.getMainLooper())
    private var shownOnWatch: String? = null

    fun files(context: Context) = TrackFiles(File(context.noBackupFilesDir, "activity-tracks"))

    /** Démarre, ou reprend après un arrêt de l'app : le fichier dit ce qui est déjà fait. */
    fun start(context: Context, config: TrackerConfig, startedAt: Long, paused: Boolean, at: Long, step: Int, stepAt: Double) {
        val current = session
        if (current?.config?.sessionId != config.sessionId) {
            val files = files(context)
            val fresh = !files.exists(config.sessionId)
            val next = TrackerSession(config) { line ->
                try {
                    files.append(config.sessionId, line)
                } catch (_: java.io.IOException) {
                    // Stockage plein : la séance continue, le tracé s'arrête là.
                }
            }
            if (fresh) next.setPaused(false, startedAt) else next.restore(files.lines(config.sessionId).asSequence(), at)
            session = next
        }
        ActivityCommandQueue.onCommand = { command ->
            if (command.optString("sessionId") == session?.config?.sessionId) {
                main.post { command(command.optString("action"), command.optLong("at", System.currentTimeMillis())) }
            }
        }
        session?.apply {
            setPaused(paused, at)
            setStep(step, stepAt)
        }
        TrackerService.start(context)
    }

    fun setPaused(paused: Boolean, at: Long, origin: String = "") {
        session?.setPaused(paused, at, origin)
        TrackerService.refresh()
        if (origin.isNotEmpty()) plugin?.emitUpdate()
    }

    private fun command(action: String, at: Long) {
        session?.command(action, minOf(at, System.currentTimeMillis()))
        shownOnWatch = null
        TrackerService.refresh()
        plugin?.emitUpdate()
    }

    /** App à l'écran : c'est elle qui écrit à la montre. Cachée, elle dort, et le service prend le relais. */
    fun showOnWatch(context: Context, now: Long) {
        val snapshot = session?.takeIf { !appVisible }?.let { WatchSnapshot.build(it, now) }
        if (snapshot == shownOnWatch) return
        shownOnWatch = snapshot
        // Pas de montre, ou services Google absents : la course continue sans elle.
        if (snapshot != null) runCatching { WearSnapshotPublisher.publish(context, snapshot) }
    }

    fun stop(context: Context) {
        session = null
        shownOnWatch = null
        ActivityCommandQueue.onCommand = null
        TrackerService.stop(context)
    }
}
