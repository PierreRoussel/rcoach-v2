package com.rcoach.app.wear

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.time.Instant

class WearOngoingSessionTest {
    private val startedAt = "2026-12-18T10:00:00.000Z"
    private val startedAtMs = Instant.parse(startedAt).toEpochMilli()

    @Test
    fun `chronometre cale sur le debut de seance`() {
        // Séance commencée il y a 5 min ; horloge monotone à 1 000 000 ms.
        val start = WearOngoingSession.stopwatchStart(startedAt, startedAtMs + 300_000, 1_000_000)
        assertEquals(700_000L, start)
    }

    @Test
    fun `identifiant non date ou futur - pas de chronometre`() {
        assertNull(WearOngoingSession.stopwatchStart("abc", startedAtMs, 1_000_000))
        assertNull(WearOngoingSession.stopwatchStart(startedAt, startedAtMs - 1, 1_000_000))
    }
}
