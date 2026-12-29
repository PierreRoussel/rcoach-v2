package com.rcoach.wearbridge

import android.content.Context
import com.google.android.gms.tasks.Task
import com.google.android.gms.wearable.DataItem
import com.google.android.gms.wearable.PutDataMapRequest
import com.google.android.gms.wearable.Wearable

/** Écrit la séance pour la montre. Utilisable par un service natif quand la WebView dort. */
object WearSnapshotPublisher {
    fun publish(context: Context, snapshotJson: String): Task<DataItem> {
        val request = PutDataMapRequest.create("/rcoach/workout_snapshot")
        request.dataMap.putString("snapshotJson", snapshotJson)
        request.dataMap.putLong("updatedAt", System.currentTimeMillis())
        return Wearable.getDataClient(context.applicationContext)
            .putDataItem(request.asPutDataRequest().setUrgent())
    }
}
