package com.rcoach.app.wear

import com.rcoach.app.wear.WearActivityClock.Kind
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class WearActivityTest {
    private val running = WearActivity(
        sessionId = "s", title = "Course", color = null, runningSinceMs = 10_000L, elapsedMs = 60_000L,
        countdownEndMs = null, finished = false, value = null, label = null, detail = null, actions = emptyList(),
    )

    @Test
    fun chrono_pausesDeduites() {
        assertEquals(WearActivityClock(65L, Kind.ELAPSED), running.clock(15_500L))
        val paused = running.copy(runningSinceMs = null)
        assertEquals(60L, paused.clock(999_999L).seconds)
        assertTrue(paused.paused)
        assertFalse(paused.copy(finished = true).paused)
    }

    @Test
    fun compteARebours_departPuisDecompte() {
        val start = running.copy(runningSinceMs = 20_000L, elapsedMs = 0L)
        assertEquals(WearActivityClock(3L, Kind.START), start.clock(17_500L))
        val round = running.copy(countdownEndMs = 90_000L)
        assertEquals(WearActivityClock(25L, Kind.COUNTDOWN), round.clock(15_500L))
        assertEquals(0L, round.clock(500_000L).seconds)
    }

    @Test
    fun texteEtCouleur() {
        assertEquals("1:05", WearActivityClock(65L, Kind.ELAPSED).text())
        assertEquals("1:01:05", WearActivityClock(3_665L, Kind.ELAPSED).text())
        assertEquals(0xFF7FB2E5L, WearActivity.parseColor("#7FB2E5"))
        assertNull(WearActivity.parseColor("bleu"))
    }
}
