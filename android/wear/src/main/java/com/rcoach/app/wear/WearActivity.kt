package com.rcoach.app.wear

import org.json.JSONObject

data class WearActivityAction(val id: String, val label: String)

/** Séance d'un autre sport que la musculation (`activity` du snapshot, voir activity-snapshot.ts). */
data class WearActivity(
    val sessionId: String,
    val title: String,
    /** Couleur « #RRGGBB » du sport, ou `null` si illisible. */
    val color: Long?,
    val runningSinceMs: Long?,
    val elapsedMs: Long,
    val countdownEndMs: Long?,
    val finished: Boolean,
    val value: String?,
    val label: String?,
    val detail: String?,
    val actions: List<WearActivityAction>,
) {
    val paused: Boolean get() = runningSinceMs == null && !finished

    /** Temps actif ; négatif pendant le compte à rebours de départ. */
    fun activeMs(nowMs: Long): Long = elapsedMs + (runningSinceMs?.let { nowMs - it } ?: 0L)

    fun clock(nowMs: Long): WearActivityClock {
        val active = activeMs(nowMs)
        val end = countdownEndMs
        return when {
            active < 0 -> WearActivityClock(ceilSeconds(-active), WearActivityClock.Kind.START)
            end != null -> WearActivityClock(ceilSeconds((end - active).coerceAtLeast(0L)), WearActivityClock.Kind.COUNTDOWN)
            else -> WearActivityClock(active / 1000L, WearActivityClock.Kind.ELAPSED)
        }
    }

    companion object {
        private const val MAX_ACTIONS = 8

        fun parse(snapshot: JSONObject): WearActivity? {
            val json = snapshot.optJSONObject("activity") ?: return null
            val sessionId = json.optText("sessionId") ?: return null
            val actions = json.optJSONArray("actions")
            return WearActivity(
                sessionId = sessionId,
                title = json.optText("title").orEmpty(),
                color = parseColor(json.optText("color")),
                runningSinceMs = json.optMillis("runningSinceMs"),
                elapsedMs = json.optMillis("elapsedMs") ?: 0L,
                countdownEndMs = json.optMillis("countdownEndMs"),
                finished = json.optBoolean("finished", false),
                value = json.optText("value"),
                label = json.optText("label"),
                detail = json.optText("detail"),
                actions = (0 until minOf(actions?.length() ?: 0, MAX_ACTIONS)).mapNotNull { index ->
                    val action = actions?.optJSONObject(index) ?: return@mapNotNull null
                    val id = action.optText("id") ?: return@mapNotNull null
                    WearActivityAction(id, action.optText("label") ?: return@mapNotNull null)
                },
            )
        }

        internal fun parseColor(text: String?): Long? {
            if (text == null || !Regex("#[0-9a-fA-F]{6}").matches(text)) return null
            return 0xFF000000L or text.substring(1).toLong(16)
        }

        private fun ceilSeconds(ms: Long): Long = (ms + 999L) / 1000L

        private fun JSONObject.optMillis(name: String): Long? =
            if (isNull(name)) null else optDouble(name).takeIf { it.isFinite() }?.toLong()
    }
}

data class WearActivityClock(val seconds: Long, val kind: Kind) {
    enum class Kind { START, COUNTDOWN, ELAPSED }

    /** « 4:05 », « 1:04:05 ». */
    fun text(): String {
        val safe = seconds.coerceAtLeast(0L)
        val rest = (safe % 60).toString().padStart(2, '0')
        val minutes = safe / 60
        return if (minutes < 60) "$minutes:$rest" else "${minutes / 60}:${(minutes % 60).toString().padStart(2, '0')}:$rest"
    }
}

/** Séance en cours, musculation ou autre sport : identifiant et titre pour l'ouverture et l'indicateur. */
internal fun JSONObject.activeSessionId(): String? = optText("sessionId") ?: optJSONObject("activity")?.optText("sessionId")

internal fun JSONObject.activeSessionTitle(): String? = optText("title") ?: optJSONObject("activity")?.optText("title")
