package com.rcoach.app.wear

import org.json.JSONObject

/**
 * Texte d'un champ JSON ; `null` si absent, vide ou `null`.
 *
 * Ne pas utiliser `optString` : sur Android il renvoie la chaîne « null » pour une valeur JSON
 * `null`. Le téléphone envoie `sessionId: null` hors séance, que la montre prenait donc pour une
 * séance en cours.
 */
internal fun JSONObject.optText(name: String): String? =
    if (isNull(name)) null else optString(name).ifBlank { null }
