package com.rcoach.app.wear

import kotlin.math.ceil
import kotlin.math.sqrt

/**
 * Marges de la zone sûre d'un écran de montre (Wear App Quality WO-V16 : rien ne doit être coupé
 * par les bords). Sur un écran rond, le contenu est tenu dans le carré inscrit dans le cercle :
 * ses quatre coins touchent le bord, donc aucun texte ni bouton ne peut en déborder.
 */
object WearSafeArea {
    /** Part de chaque côté hors du carré inscrit : (1 - 1/√2) / 2 ≈ 14,65 %. */
    private val ROUND_INSET_FRACTION = (1.0 - 1.0 / sqrt(2.0)) / 2.0

    /**
     * Marge verticale réduite quand le premier et le dernier élément sont étroits (titre court,
     * bouton compact : au plus [NARROW_EDGE_MAX_WIDTH_FRACTION] de la largeur) : à cette distance
     * du bord, la corde du cercle est encore plus large qu'eux.
     */
    private const val NARROW_EDGE_INSET_FRACTION = 0.09
    const val NARROW_EDGE_MAX_WIDTH_FRACTION = 0.57

    /** Marge minimale des écrans rectangulaires. */
    const val SQUARE_INSET_DP = 8

    data class Insets(val horizontalDp: Int, val verticalDp: Int)

    fun insets(
        screenWidthDp: Int,
        screenHeightDp: Int,
        isRound: Boolean,
        narrowEdges: Boolean = false,
    ): Insets {
        if (!isRound) return Insets(SQUARE_INSET_DP, SQUARE_INSET_DP)
        val verticalFraction = if (narrowEdges) NARROW_EDGE_INSET_FRACTION else ROUND_INSET_FRACTION
        return Insets(
            horizontalDp = ceil(screenWidthDp * ROUND_INSET_FRACTION).toInt(),
            verticalDp = ceil(screenHeightDp * verticalFraction).toInt(),
        )
    }
}
