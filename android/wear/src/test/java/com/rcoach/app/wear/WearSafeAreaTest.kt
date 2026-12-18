package com.rcoach.app.wear

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.hypot

class WearSafeAreaTest {
    @Test
    fun `ecran rond - les coins de la zone sure restent dans le cercle`() {
        for (size in listOf(192, 204, 225, 228, 240)) {
            val insets = WearSafeArea.insets(size, size, isRound = true)
            val radius = size / 2.0
            val cornerDistance = hypot(radius - insets.horizontalDp, radius - insets.verticalDp)
            assertTrue("coin hors du cercle à ${size}dp", cornerDistance <= radius)
        }
    }

    @Test
    fun `petit ecran rond - 136dp utiles a 192dp`() {
        val insets = WearSafeArea.insets(192, 192, isRound = true)
        assertEquals(WearSafeArea.Insets(29, 29), insets)
    }

    @Test
    fun `bords etroits - un element etroit tient dans la corde du cercle a la marge reduite`() {
        for (size in listOf(192, 204, 225, 228, 240)) {
            val insets = WearSafeArea.insets(size, size, isRound = true, narrowEdges = true)
            val radius = size / 2.0
            val fromCenter = radius - insets.verticalDp
            val chord = 2 * kotlin.math.sqrt(radius * radius - fromCenter * fromCenter)
            assertTrue(
                "corde trop courte à ${size}dp",
                chord >= size * WearSafeArea.NARROW_EDGE_MAX_WIDTH_FRACTION,
            )
        }
    }

    @Test
    fun `ecran rectangulaire - marge minimale`() {
        assertEquals(
            WearSafeArea.Insets(WearSafeArea.SQUARE_INSET_DP, WearSafeArea.SQUARE_INSET_DP),
            WearSafeArea.insets(180, 200, isRound = false),
        )
    }
}
