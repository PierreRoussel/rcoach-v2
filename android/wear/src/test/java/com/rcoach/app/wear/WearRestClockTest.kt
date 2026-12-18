package com.rcoach.app.wear

import org.junit.Assert.assertEquals
import org.junit.Test

class WearRestClockTest {
    @Test
    fun secondsRemaining_arrondiSuperieur() {
        assertEquals(90, WearRestClock.secondsRemaining(90_000L, 0L))
        assertEquals(90, WearRestClock.secondsRemaining(90_000L, 1L))
        assertEquals(89, WearRestClock.secondsRemaining(90_000L, 1_000L))
        assertEquals(1, WearRestClock.secondsRemaining(1_000L, 999L))
    }

    @Test
    fun secondsRemaining_jamaisNegatif() {
        assertEquals(0, WearRestClock.secondsRemaining(1_000L, 1_000L))
        assertEquals(0, WearRestClock.secondsRemaining(1_000L, 50_000L))
    }

    @Test
    fun millisUntilNextTick_aligneSurLaSeconde() {
        assertEquals(1_000L, WearRestClock.millisUntilNextTick(10_000L, 0L))
        assertEquals(250L, WearRestClock.millisUntilNextTick(10_000L, 750L))
        assertEquals(0L, WearRestClock.millisUntilNextTick(10_000L, 10_000L))
        assertEquals(0L, WearRestClock.millisUntilNextTick(10_000L, 20_000L))
    }

    @Test
    fun format_secondesPuisMinutes() {
        assertEquals("0 s", WearRestClock.format(0))
        assertEquals("0 s", WearRestClock.format(-5))
        assertEquals("45 s", WearRestClock.format(45))
        assertEquals("1:00", WearRestClock.format(60))
        assertEquals("1:30", WearRestClock.format(90))
        assertEquals("10:05", WearRestClock.format(605))
    }
}
