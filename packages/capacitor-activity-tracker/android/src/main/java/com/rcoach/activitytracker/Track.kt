package com.rcoach.activitytracker

import kotlin.math.asin
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Journal GPS → distance, kilomètres, allure. Jumeau de `src/lib/activity/gps/track.ts` : les deux
 * lisent les mêmes lignes et passent les mêmes essais (`vectors/`). Toute règle change des deux côtés.
 */
class Track(private val maxSpeed: Double) {
    private class Fix(val t: Long, val lat: Double, val lng: Double)
    private class Mark(val active: Double, val meters: Double)

    var meters = 0.0
        private set
    var gapMeters = 0.0
        private set
    var lastFixAt: Long? = null
        private set
    /** Temps actif (s) à chaque kilomètre franchi. */
    val kilometers = mutableListOf<Double>()

    var runningSince: Long? = null
        private set
    /** Temps actif (ms) avant la période en cours. */
    var activeBefore = 0L
        private set
    private var last: Fix? = null
    private var anchor: Fix? = null
    private var rejected = 0
    private val recent = ArrayDeque<Mark>()

    val laps: List<Int>
        get() = kilometers.mapIndexed { index, at ->
            at.roundToInt() - (if (index == 0) 0 else kilometers[index - 1].roundToInt())
        }

    val running get() = runningSince != null

    fun active(at: Long): Double = (activeBefore + (runningSince?.let { max(0, at - it) } ?: 0)) / 1_000.0

    fun push(line: String) {
        val parts = line.split(',')
        val t = parts.getOrNull(1)?.toLongOrNull() ?: return
        when (parts[0]) {
            "R" -> if (runningSince == null) {
                runningSince = t
                cut()
            }
            "P" -> runningSince?.let {
                activeBefore += max(0, t - it)
                runningSince = null
                cut()
            }
            "F" -> {
                val lat = parts.getOrNull(2)?.toDoubleOrNull() ?: return
                val lng = parts.getOrNull(3)?.toDoubleOrNull() ?: return
                val accuracy = parts.getOrNull(4)?.toDoubleOrNull() ?: return
                fix(Fix(t, lat, lng), accuracy)
            }
        }
    }

    private fun cut() {
        last = null
        anchor = null
        rejected = 0
        recent.clear()
    }

    private fun fix(fix: Fix, accuracy: Double) {
        val since = runningSince ?: return
        if (fix.t < since || accuracy > MAX_ACCURACY) return
        val previous = last
        val from = anchor
        if (previous == null || from == null) {
            restart(fix)
            return
        }
        if (fix.t <= previous.t) return
        val dt = (fix.t - previous.t) / 1_000.0
        val gap = dt >= GAP_SECONDS
        if (distance(previous, fix) / dt > maxSpeed) {
            rejected += 1
            // Le point de départ était faux, ou le trou est impossible à relier : on repart d'ici.
            if (gap || rejected >= MAX_REJECTED) restart(fix)
            return
        }
        rejected = 0
        last = fix
        lastFixAt = fix.t
        val step = distance(from, fix)
        if (!gap && step < max(MIN_STEP, accuracy / 2)) return
        if (gap) {
            gapMeters += step
            recent.clear()
        }
        advance(from, fix, step)
        anchor = fix
    }

    private fun restart(fix: Fix) {
        last = fix
        anchor = fix
        lastFixAt = fix.t
        rejected = 0
        recent.clear()
        recent.addLast(Mark(active(fix.t), meters))
    }

    private fun advance(from: Fix, to: Fix, step: Double) {
        val start = active(from.t)
        val end = active(to.t)
        val before = meters
        meters += step
        var next = (kilometers.size + 1) * KILOMETER
        while (next <= meters) {
            kilometers.add(start + (end - start) * ((next - before) / step))
            next += KILOMETER
        }
        recent.addLast(Mark(end, meters))
        while (recent.size > 2 && recent[1].active <= end - PACE_SECONDS) recent.removeFirst()
    }

    /** Vitesse (m/s) des 30 dernières secondes ; null à l'arrêt, au départ ou sans signal. */
    fun speed(now: Long): Double? {
        val first = recent.firstOrNull() ?: return null
        val seconds = min(active(now) - first.active, PACE_SECONDS + 10)
        val covered = meters - first.meters
        return if (seconds < PACE_MIN_SECONDS || covered < PACE_MIN_METERS || lost(now)) null else covered / seconds
    }

    fun lost(now: Long): Boolean = lastFixAt?.let { now - it >= LOST_MS } ?: false

    companion object {
        const val KILOMETER = 1_000.0
        const val LOST_MS = 10_000L
        private const val MAX_ACCURACY = 30.0
        private const val MIN_STEP = 5.0
        private const val GAP_SECONDS = 30.0
        private const val MAX_REJECTED = 5
        private const val PACE_SECONDS = 30.0
        private const val PACE_MIN_SECONDS = 10.0
        private const val PACE_MIN_METERS = 10.0
        private const val EARTH = 6_371_008.8

        private fun distance(a: Fix, b: Fix): Double {
            val lat1 = Math.toRadians(a.lat)
            val lat2 = Math.toRadians(b.lat)
            val dLat = sin((lat2 - lat1) / 2)
            val dLng = sin(Math.toRadians(b.lng - a.lng) / 2)
            return 2 * EARTH * asin(min(1.0, sqrt(dLat * dLat + cos(lat1) * cos(lat2) * dLng * dLng)))
        }
    }
}
