package com.rcoach.app.wear

import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.lifecycle.lifecycleScope
import com.google.android.gms.wearable.DataMapItem
import com.google.android.gms.wearable.Wearable
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.wear.compose.material.MaterialTheme
import androidx.wear.compose.material.Text
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import org.json.JSONObject

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        // Écran de démarrage Wear OS : icône 48x48dp sur fond noir (Wear App Quality / Branded launch).
        installSplashScreen()
        super.onCreate(savedInstanceState)
        registerWearCapability()
        setContent {
            MaterialTheme {
                ProvideWearSyncRepository {
                    WearApp()
                }
            }
        }
    }

    override fun onResume() {
        super.onResume()
        // Au retour de veille ou d'une autre app : relit le dernier état publié par le téléphone.
        refreshLatestWorkoutSnapshot()
    }

    private fun registerWearCapability() {
        lifecycleScope.launch {
            try {
                Wearable.getCapabilityClient(this@MainActivity)
                    .addLocalCapability(WEAR_CAPABILITY)
                    .await()
            } catch (_: Exception) {
                // Déjà enregistrée ou indisponible hors Google Play Services.
            }
        }
    }

    private fun refreshLatestWorkoutSnapshot() {
        lifecycleScope.launch {
            try {
                val items = Wearable.getDataClient(this@MainActivity)
                    .getDataItems(Uri.parse("wear://*/rcoach/workout_snapshot"))
                    .await()

                val latest = items.maxByOrNull { item ->
                    DataMapItem.fromDataItem(item).dataMap.getLong("updatedAt", 0L)
                } ?: return@launch

                val snapshotJson = DataMapItem.fromDataItem(latest).dataMap
                    .getString("snapshotJson")
                    ?: return@launch

                WearSessionBridge.emitSnapshot(JSONObject(snapshotJson))
            } catch (_: Exception) {
                // Pas de snapshot en cache — normal hors séance.
            }
        }
    }

    companion object {
        private const val WEAR_CAPABILITY = "rcoach_wear"
    }
}

@Composable
fun WearApp() {
    val context = LocalContext.current
    val viewModel: WearWorkoutViewModel = viewModel(
        factory = WearWorkoutViewModelFactory(
            LocalWearSyncRepository.current,
            context.getString(R.string.wear_default_session_title),
            context.getString(R.string.wear_default_exercise_name),
            context.applicationContext,
        ),
    )
    val state by viewModel.uiState.collectAsState()

    // Vérifie la liaison téléphone à chaque reprise (sortie de veille, retour sur l'app).
    val lifecycleOwner = LocalLifecycleOwner.current
    DisposableEffect(lifecycleOwner, viewModel) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) viewModel.refreshPhoneConnection()
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    if (!state.sessionActive) {
        WearIdleScreen(phoneReachable = state.phoneReachable)
        return
    }

    if (state.isResting) {
        WearRestScreen(
            restSecondsLeft = state.restSecondsLeft,
            nextStepLabel = state.nextStepLabel,
            commandFailed = state.commandFailed,
            onAdjustRest = viewModel::adjustRest,
            onSkipRest = viewModel::skipRest,
        )
        return
    }

    WearActiveWorkoutScreen(
        state = state,
        onWeightChange = viewModel::setWeight,
        onRepsChange = viewModel::setReps,
        onRpeChange = viewModel::setRpe,
        onCycleSetType = viewModel::cycleSetType,
        onLogSet = viewModel::logSet,
        onPrevStep = viewModel::goToPreviousStep,
        onNextStep = viewModel::goToNextStep,
    )
}
