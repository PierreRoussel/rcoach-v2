package com.rcoach.app.wear

import android.content.Context
import android.util.Log
import com.google.android.gms.wearable.CapabilityClient
import com.google.android.gms.wearable.DataClient
import com.google.android.gms.wearable.DataEvent
import com.google.android.gms.wearable.DataEventBuffer
import com.google.android.gms.wearable.DataMapItem
import com.google.android.gms.wearable.Wearable
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.tasks.await
import org.json.JSONObject

class WearSyncRepository(context: Context) : DataClient.OnDataChangedListener {
    private val appContext = context.applicationContext
    private val dataClient = Wearable.getDataClient(appContext)
    private val messageClient = Wearable.getMessageClient(appContext)

    var onSnapshot: ((JSONObject) -> Unit)? = null

    fun start() {
        dataClient.addListener(this)
    }

    fun stop() {
        dataClient.removeListener(this)
    }

    override fun onDataChanged(dataEvents: DataEventBuffer) {
        for (event in dataEvents) {
            if (event.type != DataEvent.TYPE_CHANGED) continue
            if (event.dataItem.uri.path != "/rcoach/workout_snapshot") continue

            // Un snapshot illisible ne doit pas faire planter l'app montre.
            val snapshot = parseWorkoutSnapshot(event) ?: continue
            onSnapshot?.invoke(snapshot)
        }
    }

    /**
     * Envoie une commande au téléphone. Renvoie `false` si aucun téléphone n'est joignable
     * ou si l'envoi échoue (Bluetooth coupé, Play Services indisponible…) : jamais d'exception,
     * pour ne pas faire planter la coroutine appelante.
     */
    suspend fun sendCommand(commandJson: String): Boolean {
        return try {
            val nodeId = findPhoneNodeId() ?: return false
            messageClient.sendMessage(nodeId, "/rcoach/watch_command", commandJson.toByteArray()).await()
            true
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (error: Exception) {
            Log.w(TAG, "Commande montre non envoyée", error)
            false
        }
    }

    /** `true` si un téléphone appairé est actuellement joignable. */
    suspend fun isPhoneReachable(): Boolean {
        return try {
            Wearable.getNodeClient(appContext).connectedNodes.await().isNotEmpty()
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            false
        }
    }

    private suspend fun findPhoneNodeId(): String? {
        val nodeClient = Wearable.getNodeClient(appContext)
        val capabilityClient = Wearable.getCapabilityClient(appContext)

        nodeClient.connectedNodes.await().firstOrNull()?.id?.let { return it }
        capabilityClient
            .getCapability(PHONE_CAPABILITY, CapabilityClient.FILTER_REACHABLE)
            .await()
            .nodes
            .firstOrNull()
            ?.id
            ?.let { return it }
        return capabilityClient
            .getCapability(PHONE_CAPABILITY, CapabilityClient.FILTER_ALL)
            .await()
            .nodes
            .firstOrNull()
            ?.id
    }

    companion object {
        private const val TAG = "RCoachWear"
        private const val PHONE_CAPABILITY = "rcoach_phone"
    }
}

/** Lit le JSON du snapshot d'un DataEvent ; `null` si absent ou invalide. */
internal fun parseWorkoutSnapshot(event: DataEvent): JSONObject? {
    return try {
        val json = DataMapItem.fromDataItem(event.dataItem).dataMap.getString("snapshotJson")
            ?: return null
        JSONObject(json)
    } catch (error: Exception) {
        Log.w("RCoachWear", "Snapshot montre illisible", error)
        null
    }
}
