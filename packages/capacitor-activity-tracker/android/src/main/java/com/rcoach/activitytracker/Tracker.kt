package com.rcoach.activitytracker

import android.content.Context
import java.io.File

/** Service système toujours présent sur un téléphone. */
internal inline fun <reified T : Any> Context.service(): T = checkNotNull(getSystemService(T::class.java))

/** Séance GPS en cours, partagée par l'app, le service et la notification. Tout passe par le fil principal. */
internal object Tracker {
    var plugin: ActivityTrackerPlugin? = null
    var appVisible = false
    var session: TrackerSession? = null
        private set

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

    fun stop(context: Context) {
        session = null
        TrackerService.stop(context)
    }
}
