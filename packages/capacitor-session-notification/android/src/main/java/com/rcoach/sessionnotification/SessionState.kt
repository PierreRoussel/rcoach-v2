package com.rcoach.sessionnotification

import org.json.JSONArray
import org.json.JSONObject

enum class Phase { READY, REST, HOLD, DONE, INFO }

data class SessionStep(
    val exerciseIndex: Int,
    val setIndex: Int,
    val exerciseId: String,
    val title: String,
    val detail: String,
    val restSeconds: Int,
    val holdSeconds: Int?,
)

/**
 * Séance telle que la notification la connaît. L'app en fournit le plan à chaque changement ;
 * en arrière-plan (WebView figée ou app tuée) c'est cet état qui avance, et `events` garde
 * chaque action pour que l'app les rejoue à son retour. Sans dépendance Android : testé en JVM.
 */
data class SessionState(
    val sessionId: String,
    val title: String,
    val phase: Phase,
    val endsAt: Long?,
    val holdSeconds: Int?,
    val infoText: String?,
    /** Le repos vient de se terminer : le texte le dit jusqu'à la prochaine action. */
    val restOver: Boolean,
    val steps: List<SessionStep>,
    val events: List<JSONObject>,
    val nextEventId: Int,
) {
    val current: SessionStep? get() = steps.firstOrNull()

    /** Échéance du minuteur en cours, null s'il n'y en a pas. */
    val timerEndsAt: Long? get() = if (phase == Phase.REST || phase == Phase.HOLD) endsAt else null

    /** Identifie l'écran affiché : un bouton d'une notification périmée est ignoré. */
    val key: String get() = "$sessionId/$phase/${current?.exerciseIndex}/${current?.setIndex}/${endsAt ?: 0}"

    /** Bouton de la notification : valider, démarrer/terminer un maintien, passer le repos. */
    fun act(now: Long): SessionState = when (phase) {
        Phase.READY -> if (current?.holdSeconds != null) startHold(now) else complete(now, null)
        Phase.HOLD -> {
            val target = holdSeconds ?: 0
            val left = (((endsAt ?: now) - now).coerceAtLeast(0) + 999) / 1000
            complete(now, (target - left.toInt()).coerceIn(1, target.coerceAtLeast(1)))
        }
        Phase.REST -> endRest(now, over = false)
        Phase.DONE, Phase.INFO -> this
    }

    /** Applique les échéances passées (un maintien peut enchaîner sur un repos). */
    fun settle(now: Long): SessionState {
        val end = timerEndsAt ?: return this
        if (end > now) return this
        val next = if (phase == Phase.HOLD) complete(end, holdSeconds) else endRest(end, over = true)
        return next.settle(now)
    }

    fun ack(upTo: Int) = copy(events = events.filter { it.getInt("id") > upTo })

    private fun startHold(now: Long): SessionState {
        val step = current ?: return this
        val seconds = step.holdSeconds ?: return this
        return copy(phase = Phase.HOLD, endsAt = now + seconds * 1000L, holdSeconds = seconds, restOver = false)
            .record("startHold", now, step, seconds)
    }

    private fun complete(at: Long, durationSeconds: Int?): SessionState {
        val step = current ?: return this
        val rest = steps.drop(1)
        val resting = rest.isNotEmpty() && step.restSeconds > 0
        return copy(
            phase = if (rest.isEmpty()) Phase.DONE else if (resting) Phase.REST else Phase.READY,
            endsAt = if (resting) at + step.restSeconds * 1000L else null,
            holdSeconds = null,
            restOver = false,
            steps = rest,
        ).record("complete", at, step, durationSeconds)
    }

    private fun endRest(at: Long, over: Boolean) =
        copy(phase = if (steps.isEmpty()) Phase.DONE else Phase.READY, endsAt = null, restOver = over)
            .record("endRest", at, null, null)

    private fun record(type: String, at: Long, step: SessionStep?, durationSeconds: Int?): SessionState {
        val event = JSONObject()
            .put("id", nextEventId)
            .put("sessionId", sessionId)
            .put("type", type)
            .put("at", at)
        if (step != null) {
            event.put("exerciseIndex", step.exerciseIndex)
                .put("setIndex", step.setIndex)
                .put("exerciseId", step.exerciseId)
        }
        if (durationSeconds != null) event.put("durationSeconds", durationSeconds)
        return copy(events = events + event, nextEventId = nextEventId + 1)
    }

    fun toJson(): String = JSONObject()
        .put("sessionId", sessionId)
        .put("title", title)
        .put("phase", phase.name.lowercase())
        .put("endsAt", endsAt ?: JSONObject.NULL)
        .put("holdSeconds", holdSeconds ?: JSONObject.NULL)
        .put("infoText", infoText ?: JSONObject.NULL)
        .put("restOver", restOver)
        .put("events", JSONArray(events))
        .put("nextEventId", nextEventId)
        .put(
            "steps",
            JSONArray(
                steps.map {
                    JSONObject()
                        .put("exerciseIndex", it.exerciseIndex)
                        .put("setIndex", it.setIndex)
                        .put("exerciseId", it.exerciseId)
                        .put("title", it.title)
                        .put("detail", it.detail)
                        .put("restSeconds", it.restSeconds)
                        .put("holdSeconds", it.holdSeconds ?: JSONObject.NULL)
                },
            ),
        )
        .toString()

    companion object {
        fun fromJson(text: String): SessionState {
            val json = JSONObject(text)
            val steps = json.getJSONArray("steps")
            val events = json.optJSONArray("events") ?: JSONArray()
            return SessionState(
                sessionId = json.getString("sessionId"),
                title = json.getString("title"),
                phase = Phase.valueOf(json.getString("phase").uppercase()),
                endsAt = if (json.isNull("endsAt")) null else json.getLong("endsAt"),
                holdSeconds = json.intOrNull("holdSeconds"),
                infoText = if (json.isNull("infoText")) null else json.getString("infoText"),
                restOver = json.optBoolean("restOver", false),
                steps = (0 until steps.length()).map { index ->
                    val step = steps.getJSONObject(index)
                    SessionStep(
                        exerciseIndex = step.getInt("exerciseIndex"),
                        setIndex = step.getInt("setIndex"),
                        exerciseId = step.getString("exerciseId"),
                        title = step.getString("title"),
                        detail = step.getString("detail"),
                        restSeconds = step.getInt("restSeconds"),
                        holdSeconds = step.intOrNull("holdSeconds"),
                    )
                },
                events = (0 until events.length()).map { events.getJSONObject(it) },
                nextEventId = json.optInt("nextEventId", 1),
            )
        }

        private fun JSONObject.intOrNull(name: String) = if (isNull(name)) null else getInt(name)
    }
}
