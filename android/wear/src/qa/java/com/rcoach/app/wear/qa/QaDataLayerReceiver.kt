package com.rcoach.app.wear.qa

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Base64
import android.util.Log
import com.google.android.gms.wearable.PutDataMapRequest
import com.google.android.gms.wearable.Wearable

/**
 * Joue le rôle du téléphone sur un émulateur : écrit dans le vrai Data Layer le même DataItem que
 * `WearBridgePlugin.publishSnapshot`. Google Play Services le redistribue ensuite à l'app par le
 * chemin de production (WearWorkoutDataService + listener). Présent dans la variante `qa` seulement.
 */
class QaDataLayerReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val json = String(Base64.decode(intent.getStringExtra("snapshot").orEmpty(), Base64.DEFAULT))
        val request = PutDataMapRequest.create("/rcoach/workout_snapshot")
        request.dataMap.putString("snapshotJson", json)
        request.dataMap.putLong("updatedAt", System.currentTimeMillis())
        Wearable.getDataClient(context.applicationContext)
            .putDataItem(request.asPutDataRequest().setUrgent())
            .addOnSuccessListener { Log.i(TAG, "PUBLISHED ${it.uri}") }
            .addOnFailureListener { Log.e(TAG, "PUBLISH_FAILED", it) }
    }

    private companion object {
        const val TAG = "RCoachQa"
    }
}
