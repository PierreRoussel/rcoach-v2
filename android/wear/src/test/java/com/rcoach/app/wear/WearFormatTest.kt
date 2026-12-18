package com.rcoach.app.wear

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class WearFormatTest {
    @Test
    fun weight_virguleFrancaise() {
        assertEquals("-", WearFormat.weight(null))
        assertEquals("60,0", WearFormat.weight(60.0))
        assertEquals("102,5", WearFormat.weight(102.5))
        assertEquals("0,0", WearFormat.weight(0.0))
    }

    @Test
    fun weightCompact_arrondiAuDemiKilo() {
        assertEquals("60 kg", WearFormat.weightCompact(60.0))
        assertEquals("62,5 kg", WearFormat.weightCompact(62.4))
        assertEquals("63 kg", WearFormat.weightCompact(62.9))
    }

    @Test
    fun rpe_entierOuDemi() {
        assertEquals("8", WearFormat.rpe(8.0))
        assertEquals("8,5", WearFormat.rpe(8.5))
    }

    @Test
    fun rpeSanitize_bornesEtPas() {
        assertEquals(8.5, WearRpe.sanitize(8.5)!!, 0.0)
        assertNull(WearRpe.sanitize(null))
        assertNull(WearRpe.sanitize(Double.NaN))
        assertNull(WearRpe.sanitize(0.5))
        assertNull(WearRpe.sanitize(10.5))
        assertNull(WearRpe.sanitize(7.3))
        assertEquals(19, WearRpe.VALUES.size)
    }

    @Test
    fun setTypes_cycleNormalEchauffementEchec() {
        assertEquals(WearSetTypes.WARMUP, WearSetTypes.next(WearSetTypes.NORMAL))
        assertEquals(WearSetTypes.FAILURE, WearSetTypes.next(WearSetTypes.WARMUP))
        assertEquals(WearSetTypes.NORMAL, WearSetTypes.next(WearSetTypes.FAILURE))
        assertEquals(WearSetTypes.NORMAL, WearSetTypes.next("inconnu"))
    }
}
