package com.rcoach.app.wear

import android.Manifest
import android.net.Uri
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import com.google.android.gms.wearable.DataMapItem
import com.google.android.gms.wearable.Wearable
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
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
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import org.json.JSONObject

class MainActivity : ComponentActivity() {
    private var notificationPermissionAsked = false

    private val notificationPermission =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            if (granted) publishOngoingSession()
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        // Écran de démarrage Wear OS : icône 48x48dp sur fond noir (Wear App Quality / Branded launch).
        installSplashScreen()
        super.onCreate(savedInstanceState)
        registerWearCapability()
        keepSnapshotFresh()
        setContent {
            MaterialTheme {
                ProvideWearSyncRepository {
                    WearApp(onSessionActive = ::ensureOngoingSession)
                }
            }
        }
    }

    /**
     * Séance en cours : publie l'Ongoing Activity (cadran + Récents). Sur Wear OS 4+, demande
     * d'abord l'autorisation de notification — une seule fois par ouverture de l'app.
     */
    private fun ensureOngoingSession() {
        if (WearOngoingSession.canPost(this)) {
            publishOngoingSession()
            return
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !notificationPermissionAsked) {
            notificationPermissionAsked = true
            notificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
    }

    private fun publishOngoingSession() {
        WearSessionBridge.snapshots.replayCache.lastOrNull()?.let { snapshot ->
            WearOngoingSession.handleSnapshot(this, snapshot)
        }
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

    /**
     * App au premier plan : relit l'état publié par le téléphone à la reprise, puis régulièrement.
     * Filet de sécurité si une notification du Data Layer se perd (constaté sur Wear OS 7).
     */
    private fun keepSnapshotFresh() {
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.RESUMED) {
                while (true) {
                    refreshLatestWorkoutSnapshot()
                    delay(SNAPSHOT_REFRESH_MS)
                }
            }
        }
    }

    private suspend fun refreshLatestWorkoutSnapshot() {
        try {
            val items = Wearable.getDataClient(this)
                .getDataItems(Uri.parse("wear://*/rcoach/workout_snapshot"))
                .await()
            val snapshotJson = try {
                items.map { DataMapItem.fromDataItem(it).dataMap }
                    .maxByOrNull { it.getLong("updatedAt", 0L) }
                    ?.getString("snapshotJson")
            } finally {
                items.release()
            } ?: return

            val snapshot = JSONObject(snapshotJson)
            // Déjà affiché : ne pas écraser le poids ou les reps en cours de modification.
            if (WearSessionBridge.isCurrent(snapshot)) return
            // Séance terminée pendant que l'app était fermée : retire aussi l'indicateur.
            WearOngoingSession.handleSnapshot(this, snapshot)
            WearSessionBridge.emitSnapshot(snapshot)
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            // Pas de snapshot en cache — normal hors séance.
        }
    }

    companion object {
        private const val SNAPSHOT_REFRESH_MS = 5_000L
        private const val WEAR_CAPABILITY = "rcoach_wear"
    }
}

@Composable
fun WearApp(onSessionActive: () -> Unit = {}) {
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

    val activity = state.activity
    LaunchedEffect(state.sessionId, activity?.sessionId) {
        if (state.sessionActive || activity != null) onSessionActive()
    }

    if (activity != null) {
        WearActivityScreen(
            activity = activity,
            commandFailed = state.commandFailed,
            commandPending = state.commandPending,
            onAction = viewModel::sendActivityAction,
        )
        return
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
