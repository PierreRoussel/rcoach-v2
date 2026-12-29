package com.rcoach.activitytracker

import java.util.Locale
import kotlin.math.floor
import kotlin.math.roundToInt
import org.json.JSONArray
import org.json.JSONObject

/**
 * La course au poignet quand la WebView dort. Même forme que `ActivitySnapshot`
 * (`src/lib/wear/activity-snapshot.ts`) : la montre ne sait pas qui a écrit.
 */
internal object WatchSnapshot {
    /** Pas de la distance affichée : la montre n'est pas réveillée à chaque foulée. */
    private const val SHOWN_METERS = 50
    private const val COLOR = "#7FB2E5"

    fun build(session: TrackerSession, now: Long): String {
        val track = session.track
        val step = session.step
        val intervals = session.config.steps.isNotEmpty()
        val meters = floor(track.meters / SHOWN_METERS) * SHOWN_METERS
        val lost = track.running && track.lost(now)
        val activity = JSONObject()
            .put("sessionId", session.config.sessionId)
            .put("title", session.config.title)
            .put("color", COLOR)
            .put("runningSinceMs", track.runningSince ?: JSONObject.NULL)
            .put("elapsedMs", track.activeBefore)
            .put("countdownEndMs", countdownEnd(session, now) ?: JSONObject.NULL)
            .put("finished", session.finished)
            .put("value", if (intervals) JSONObject.NULL else distance(meters, session.config.goalMeters))
            .put("label", if (intervals) step?.name ?: "Fractionné terminé" else average(session, meters, now) ?: JSONObject.NULL)
            .put(
                "detail",
                when {
                    lost -> "Signal GPS perdu"
                    step?.meters != null -> "${step.meters} m"
                    !intervals && track.laps.isNotEmpty() -> "Km ${track.laps.size} en ${clock(track.laps.last())}"
                    else -> JSONObject.NULL
                },
            )
            .put(
                "actions",
                JSONArray().apply {
                    if (step != null && !session.finished) put(JSONObject().put("id", "step").put("label", "Étape suivante"))
                },
            )
        // `sessionId: null` au premier niveau : une ancienne app montre reste au repos.
        return JSONObject().put("sessionId", JSONObject.NULL).put("activity", activity).toString()
    }

    private fun countdownEnd(session: TrackerSession, now: Long): Long? {
        if (session.finished) return null
        session.stepEndsAt?.let { return (it * 1_000).toLong() }
        return session.config.goalSeconds?.takeIf { session.track.active(now) < it }?.let { it * 1_000L }
    }

    private fun distance(meters: Double, goal: Int?): String {
        val done = kilometers(meters)
        return if (goal == null) "$done km" else "$done / ${kilometers(goal.toDouble())} km"
    }

    /** Arrondie à 5 s ou 0,5 km/h, pour ne changer que lorsque l'allure change vraiment. */
    private fun average(session: TrackerSession, meters: Double, now: Long): String? {
        val seconds = session.track.active(now)
        if (meters < 200 || seconds <= 0) return null
        return if (session.config.speedInKmh) {
            String.format(Locale.FRANCE, "%.1f km/h", (session.track.meters / seconds * 3.6 * 2).roundToInt() / 2.0)
        } else {
            "${clock((seconds / session.track.meters * 200).roundToInt() * 5)} /km"
        }
    }

    private fun kilometers(meters: Double) = String.format(Locale.FRANCE, "%.2f", meters / 1_000)

    private fun clock(seconds: Int) = String.format(Locale.FRANCE, "%d:%02d", seconds / 60, seconds % 60)
}
