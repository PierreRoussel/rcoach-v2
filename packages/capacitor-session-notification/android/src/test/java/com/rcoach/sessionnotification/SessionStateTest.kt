package com.rcoach.sessionnotification

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test

class SessionStateTest {
    private fun step(set: Int, rest: Int = 90, hold: Int? = null) =
        SessionStep(0, set, "squat", "Squat", "Série ${set + 1}/3", rest, hold)

    private fun state(vararg steps: SessionStep, phase: Phase = Phase.READY, endsAt: Long? = null) =
        SessionState("s1", "Jambes", phase, endsAt, null, null, false, steps.toList(), emptyList(), 1)

    private fun SessionState.types() = events.map { it.getString("type") }

    @Test
    fun `valider lance le repos puis passer amene a la serie suivante`() {
        val resting = state(step(0), step(1)).act(1_000)
        assertEquals(Phase.REST, resting.phase)
        assertEquals(91_000L, resting.endsAt)
        assertEquals(1, resting.current?.setIndex)

        val ready = resting.act(20_000)
        assertEquals(Phase.READY, ready.phase)
        assertFalse(ready.restOver)
        assertEquals(listOf("complete", "endRest"), ready.types())
        assertEquals(0, ready.events[0].getInt("setIndex"))
        assertEquals(listOf(1, 2), ready.events.map { it.getInt("id") })
    }

    @Test
    fun `fin naturelle du repos a son heure, meme constatee en retard`() {
        val resting = state(step(1), phase = Phase.REST, endsAt = 5_000)
        assertSame(resting, resting.settle(4_999))
        val over = resting.settle(60_000)
        assertEquals(Phase.READY, over.phase)
        assertTrue(over.restOver)
        assertEquals(5_000L, over.events.single().getLong("at"))
        assertSame(over, over.settle(70_000))
    }

    @Test
    fun `derniere serie termine la seance, sans repos on enchaine`() {
        assertEquals(Phase.DONE, state(step(2)).act(0).phase)
        val next = state(step(0, rest = 0), step(1)).act(0)
        assertEquals(Phase.READY, next.phase)
        assertNull(next.endsAt)
    }

    @Test
    fun `maintien - demarrer, terminer avant la fin ou laisser finir`() {
        val holding = state(step(0, hold = 30), step(1, hold = 30)).act(0)
        assertEquals(Phase.HOLD, holding.phase)
        val stopped = holding.act(12_400)
        assertEquals(12, stopped.events.last().getInt("durationSeconds"))
        assertEquals(Phase.REST, stopped.phase)

        // 30 s de maintien puis 90 s de repos, constatés d'un coup.
        val settled = holding.settle(200_000)
        assertEquals(Phase.READY, settled.phase)
        assertEquals(listOf("startHold", "complete", "endRest"), settled.types())
        assertEquals(30, settled.events[1].getInt("durationSeconds"))
        assertEquals(120_000L, settled.events[2].getLong("at"))
    }

    @Test
    fun `un double appui ne vise pas la serie suivante`() {
        val first = state(step(0, rest = 0), step(1))
        assertFalse(first.key == first.act(0).key)
    }

    @Test
    fun `etat conserve a l'identique apres enregistrement`() {
        val saved = state(step(0, hold = 30), step(1)).act(0).settle(40_000)
        val restored = SessionState.fromJson(saved.toJson())
        assertEquals(saved.toJson(), restored.toJson())
        assertEquals(saved.key, restored.key)
        assertEquals(listOf("complete"), restored.ack(1).types())
    }

    @Test
    fun `reveils successifs - jamais apres la fin, meme au pire retard`() {
        val endsAt = 300_000L
        var now = 0L
        var hops = 0
        while (endsAt - now > 10_000) {
            val trigger = SessionTimer.nextWakeUp(now, endsAt)
            now = trigger + (trigger - now) * 3 / 4
            assertTrue(now <= endsAt)
            hops += 1
        }
        assertTrue(hops in 1..10)
        assertEquals(endsAt, SessionTimer.nextWakeUp(now, endsAt))
    }
}
