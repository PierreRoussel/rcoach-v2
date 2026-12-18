package com.rcoach.app.wear

/**
 * Décompte local du repos, calé sur une échéance (horloge monotone) plutôt que sur une
 * succession de `delay(1000)` : pas de dérive, et valeur juste au réveil de la montre.
 */
object WearRestClock {
    private const val TICK_MS = 1000L

    /** Secondes restantes (arrondi supérieur, jamais négatif). */
    fun secondsRemaining(deadlineMs: Long, nowMs: Long): Int {
        val left = deadlineMs - nowMs
        if (left <= 0L) return 0
        return ((left + TICK_MS - 1) / TICK_MS).toInt()
    }

    /** Délai jusqu'au prochain changement de seconde affichée (1..1000 ms). */
    fun millisUntilNextTick(deadlineMs: Long, nowMs: Long): Long {
        val left = deadlineMs - nowMs
        if (left <= 0L) return 0L
        val remainder = left % TICK_MS
        return if (remainder == 0L) TICK_MS else remainder
    }

    /** « 45 s » sous la minute, « 1:30 » au-delà. */
    fun format(seconds: Int): String {
        val safe = seconds.coerceAtLeast(0)
        if (safe < 60) return "$safe s"
        val minutes = safe / 60
        val rest = safe % 60
        return "$minutes:${rest.toString().padStart(2, '0')}"
    }
}
