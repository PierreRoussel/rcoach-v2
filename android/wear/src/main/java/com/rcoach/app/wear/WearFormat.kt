package com.rcoach.app.wear

import java.text.DecimalFormat
import java.text.DecimalFormatSymbols
import java.util.Locale
import kotlin.math.roundToInt

/** Formatage français des valeurs affichées sur la montre (logique pure, testée en JVM). */
object WearFormat {
    /** « 60,0 », « 102,5 » ; « - » si non renseigné. */
    fun weight(weightKg: Double?): String {
        if (weightKg == null) return "-"
        val formatter = DecimalFormat("#0.0", DecimalFormatSymbols(Locale.FRANCE))
        return formatter.format(weightKg)
    }

    /** « 8 », « 8,5 ». */
    fun rpe(rpe: Double): String {
        return if (rpe == Math.floor(rpe)) rpe.toInt().toString() else rpe.toString().replace('.', ',')
    }

    /** Arrondi au demi-kilo : « 60 kg », « 62,5 kg ». */
    fun weightCompact(weightKg: Double): String {
        val rounded = (weightKg * 2).roundToInt() / 2.0
        return if (rounded == rounded.roundToInt().toDouble()) {
            "${rounded.roundToInt()} kg"
        } else {
            "${weight(rounded)} kg"
        }
    }
}
