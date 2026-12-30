package com.rcoach.wearbridge

import android.content.Context
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

/**
 * Appuis de la montre pendant une séance de sport. Gardés sur le téléphone jusqu'à leur lecture :
 * écran verrouillé ou app fermée, la WebView ne tourne pas, mais aucun tour ni point ne se perd.
 */
object ActivityCommandQueue {
    private const val PREFS = "rcoach_activity_commands"
    private const val KEY = "queue"
    private const val MAX_COMMANDS = 500

    /** Suivi GPS en cours : il agit tout de suite, même si la WebView dort. */
    @Volatile
    var onCommand: ((JSONObject) -> Unit)? = null

    /** `false` : ce n'est pas une commande de sport. */
    @Synchronized
    fun offer(context: Context, commandJson: String): Boolean {
        val command = try {
            JSONObject(commandJson)
        } catch (_: JSONException) {
            return false
        }
        if (command.optString("type") != "activity") return false
        val queue = read(context)
        if (queue.length() < MAX_COMMANDS) queue.put(command)
        // commit : le service peut être arrêté juste après.
        prefs(context).edit().putString(KEY, queue.toString()).commit()
        onCommand?.invoke(command)
        return true
    }

    @Synchronized
    fun drain(context: Context): String {
        val queue = read(context)
        if (queue.length() > 0) prefs(context).edit().remove(KEY).commit()
        return queue.toString()
    }

    private fun read(context: Context): JSONArray = try {
        JSONArray(prefs(context).getString(KEY, null) ?: "[]")
    } catch (_: JSONException) {
        JSONArray()
    }

    private fun prefs(context: Context) =
        context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
}
