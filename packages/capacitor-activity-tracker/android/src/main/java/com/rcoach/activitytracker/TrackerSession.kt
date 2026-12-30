package com.rcoach.activitytracker

import kotlin.math.roundToInt
import org.json.JSONArray
import org.json.JSONObject

/** Étape de fractionné : une durée (s) ou des mètres. */
data class TrackerStep(val name: String, val seconds: Int?, val meters: Int?)

data class TrackerConfig(
    val sessionId: String,
    val title: String,
    /** m/s ; au-delà, un point est une erreur de mesure. */
    val maxSpeed: Double,
    /** « Allure » (s par km) ou « vitesse » (km/h) dans la notification. */
    val speedInKmh: Boolean,
    val goalMeters: Int?,
    val goalSeconds: Int?,
    val steps: List<TrackerStep>,
) {
    companion object {
        fun parse(json: String): TrackerConfig {
            val root = JSONObject(json)
            val steps = root.optJSONArray("steps") ?: JSONArray()
            return TrackerConfig(
                sessionId = root.getString("sessionId").also { require(TrackFiles.isSafe(it)) { "sessionId" } },
                title = root.optString("title", "RCoach"),
                maxSpeed = root.getDouble("maxSpeed"),
                speedInKmh = root.optBoolean("speedInKmh"),
                goalMeters = root.positive("goalMeters"),
                goalSeconds = root.positive("goalSeconds"),
                steps = (0 until steps.length()).map { index ->
                    val step = steps.getJSONObject(index)
                    TrackerStep(step.optString("name"), step.positive("seconds"), step.positive("meters"))
                },
            )
        }

        private fun JSONObject.positive(key: String): Int? = optInt(key, 0).takeIf { it > 0 }
    }
}

enum class Cue { KILOMETER, STEP, GOAL }

/**
 * La séance vue par le téléphone verrouillé : ce qui doit vibrer, et la fin des étapes en mètres.
 * Aucun code Android ici, pour pouvoir l'essayer sans téléphone.
 */
class TrackerSession(val config: TrackerConfig, private val write: (String) -> Unit) {
    val track = Track(config.maxSpeed)
    var stepIndex = 0
        private set
    private var stepActive = 0.0
    private var stepMeters = 0.0
    private var goalReached = false

    /** Terminée depuis la montre ; l'app l'enregistrera à son retour. */
    var finished = false
        private set

    val paused get() = !track.running
    val step get() = config.steps.getOrNull(stepIndex)

    /** Temps actif (s) où finit l'étape chronométrée en cours. */
    val stepEndsAt get() = step?.seconds?.let { stepActive + it }

    /** Séance reprise après un arrêt de l'app : rien ne vibre pour ce qui est déjà passé. */
    fun restore(lines: Sequence<String>, now: Long) {
        lines.forEach(track::push)
        goalReached = goalIsReached(now)
    }

    private fun log(line: String) {
        write(line)
        track.push(line)
    }

    /** `origin` : « n » quand le geste vient de la notification, à rejouer dans l'app. */
    fun setPaused(paused: Boolean, at: Long, origin: String = "") {
        if (paused == this.paused || (finished && !paused)) return
        log((if (paused) "P,$at" else "R,$at") + if (origin.isEmpty()) "" else ",$origin")
    }

    fun setStep(index: Int, startedAt: Double) {
        if (index == stepIndex) return
        stepIndex = index
        stepActive = startedAt
        stepMeters = track.meters
    }

    /** Appui sur la montre. Pause et reprise reviennent dans l'app par le fichier, comme une étape finie. */
    fun command(action: String, at: Long) {
        when (action) {
            "pause" -> setPaused(true, at, "n")
            "resume" -> setPaused(false, at, "n")
            "finish" -> {
                setPaused(true, at, "n")
                finished = true
            }
            "step" -> {
                val active = track.active(at)
                // Un double appui ne passe qu'une étape.
                if (paused || step == null || active - stepActive < DOUBLE_TAP_SECONDS) return
                write("E,$at")
                stepActive = active
                stepMeters = track.meters
                stepIndex += 1
            }
        }
    }

    fun fix(at: Long, lat: Double, lng: Double, accuracy: Float): Set<Cue> {
        if (paused) return emptySet()
        val before = track.kilometers.size
        log("F,$at,$lat,$lng,${accuracy.roundToInt()}")
        val cues = tick(at)
        return if (track.kilometers.size > before) cues + Cue.KILOMETER else cues
    }

    /** À appeler chaque seconde : étapes chronométrées et objectif en durée. */
    fun tick(now: Long): Set<Cue> {
        if (paused) return emptySet()
        val cues = mutableSetOf<Cue>()
        val active = track.active(now)
        while (true) {
            val current = step ?: break
            if (current.seconds != null) {
                if (active < stepActive + current.seconds) break
                stepActive += current.seconds
            } else {
                if (current.meters == null || track.meters - stepMeters < current.meters) break
                stepActive = active
                write("E,$now")
            }
            stepMeters = track.meters
            stepIndex += 1
            cues.add(Cue.STEP)
        }
        if (!goalReached && goalIsReached(now)) {
            goalReached = true
            cues.add(Cue.GOAL)
        }
        return cues
    }

    companion object {
        private const val DOUBLE_TAP_SECONDS = 2
    }

    private fun goalIsReached(now: Long): Boolean =
        config.goalMeters?.let { track.meters >= it } == true ||
            config.goalSeconds?.let { track.active(now) >= it } == true
}
