package com.rcoach.app.wear

import android.content.Context
import android.content.Intent
import android.util.Log
import org.json.JSONObject

object WearSessionLauncher {
    private var lastLaunchedSessionId: String? = null

    fun handleSnapshot(context: Context, snapshot: JSONObject) {
        val sessionId = snapshot.optString("sessionId", "")

        if (sessionId.isBlank()) {
            lastLaunchedSessionId = null
            return
        }

        if (sessionId == lastLaunchedSessionId) {
            return
        }

        lastLaunchedSessionId = sessionId
        openMainActivity(context)
    }

    fun openMainActivity(context: Context) {
        val intent = Intent(context, MainActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        }
        try {
            context.startActivity(intent)
        } catch (error: Exception) {
            // Lancement en arrière-plan refusé par le système : l'utilisateur ouvrira l'app.
            Log.w("RCoachWear", "Ouverture de l'app montre impossible", error)
        }
    }
}
