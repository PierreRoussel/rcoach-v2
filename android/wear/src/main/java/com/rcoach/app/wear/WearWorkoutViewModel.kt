package com.rcoach.app.wear

import android.content.Context
import android.os.SystemClock
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import org.json.JSONObject

data class WearPreviousSet(
    val weightKg: Double?,
    val reps: Int?,
)

data class WearUiState(
    val sessionActive: Boolean = false,
    val title: String = "",
    val exerciseName: String = "",
    val setNumber: Int = 1,
    val totalSets: Int = 0,
    val weightKg: Double? = null,
    val reps: Int? = null,
    val previousSet: WearPreviousSet? = null,
    val prescriptionLabel: String? = null,
    val heartRateBpm: Int? = null,
    val estimatedKcal: Int? = null,
    val isResting: Boolean = false,
    val restSecondsLeft: Int = 0,
    val restTargetSeconds: Int = 0,
    val nextStepLabel: String? = null,
    val activeExerciseIndex: Int = 0,
    val activeSetIndex: Int = 0,
    // RS-P1-04 : identifiants renvoyés avec completeStep (commande périmée rejetée par le téléphone).
    val sessionId: String? = null,
    val activeExerciseId: String? = null,
    val activeStepIndex: Int = 0,
    val canGoPrev: Boolean = false,
    val canGoNext: Boolean = false,
    // P2-07 : consignes éditables au poignet (renvoyées avec completeStep).
    val rpe: Double? = null,
    val setType: String = WearSetTypes.NORMAL,
    // Dernière commande non transmise (téléphone hors de portée) ; effacé au prochain snapshot.
    val commandFailed: Boolean = false,
    // `false` si aucun téléphone n'est joignable (vérifié à l'ouverture / reprise de l'app).
    val phoneReachable: Boolean = true,
    // Autre sport que la musculation : remplace tout l'écran de séance.
    val activity: WearActivity? = null,
    // Appui reçu par le téléphone, pas encore appliqué (écran verrouillé, app fermée).
    val commandPending: Boolean = false,
)

/** P2-07 : types de série acceptés par le téléphone (sanitizeWatchSetEdits). */
object WearSetTypes {
    const val NORMAL = "normal"
    const val WARMUP = "warmup"
    const val FAILURE = "failure"
    private val ORDER = listOf(NORMAL, WARMUP, FAILURE)

    fun next(current: String): String {
        val index = ORDER.indexOf(current)
        return ORDER[(if (index < 0) 0 else index + 1) % ORDER.size]
    }
}

/** P2-07 : RPE 1–10 par pas de 0,5 ; null = non renseigné. */
object WearRpe {
    val VALUES: List<Double> = (2..20).map { it / 2.0 }

    fun sanitize(value: Double?): Double? {
        if (value == null || value.isNaN()) return null
        if (value < 1.0 || value > 10.0) return null
        val doubled = value * 2.0
        return if (doubled == Math.rint(doubled)) value else null
    }
}

class WearWorkoutViewModel(
    private val repository: WearSyncRepository,
    private val defaultSessionTitle: String,
    private val defaultExerciseName: String,
    private val appContext: Context,
) : ViewModel() {
    private val _uiState = MutableStateFlow(WearUiState())
    val uiState: StateFlow<WearUiState> = _uiState.asStateFlow()

    private var restJob: Job? = null
    private var pendingJob: Job? = null
    private var totalSteps: Int = 0
    private var activeStepIndex: Int = 0
    private var restCompleteHapticFired = false

    init {
        // Une seule source pour le ViewModel : le pont (qui rejoue le dernier snapshot connu).
        repository.onSnapshot = { json -> WearSessionBridge.emitSnapshot(json) }
        repository.start()
        viewModelScope.launch {
            WearSessionBridge.snapshots.collect { json ->
                applySnapshot(json)
            }
        }
    }

    override fun onCleared() {
        repository.onSnapshot = null
        repository.stop()
        super.onCleared()
    }

    /** Vérifie la connexion au téléphone (ouverture / reprise de l'app). */
    fun refreshPhoneConnection() {
        viewModelScope.launch {
            val reachable = repository.isPhoneReachable()
            _uiState.value = _uiState.value.copy(phoneReachable = reachable)
        }
    }

    private fun sendCommand(command: JSONObject) {
        viewModelScope.launch {
            val sent = repository.sendCommand(command.toString())
            _uiState.value = _uiState.value.copy(
                commandFailed = !sent,
                phoneReachable = if (sent) true else _uiState.value.phoneReachable,
            )
        }
    }

    private fun applySnapshot(json: JSONObject) {
        val sessionId = json.optText("sessionId")

        val activity = if (sessionId == null) WearActivity.parse(json) else null
        pendingJob?.cancel()
        if (activity != null) {
            restJob?.cancel()
            _uiState.value = WearUiState(activity = activity, phoneReachable = _uiState.value.phoneReachable)
            return
        }

        if (sessionId == null) {
            restJob?.cancel()
            totalSteps = 0
            activeStepIndex = 0
            _uiState.value = WearUiState(phoneReachable = _uiState.value.phoneReachable)
            return
        }

        totalSteps = json.optInt("totalSteps", 0)
        activeStepIndex = json.optInt("activeStepIndex", 0)

        val currentStep = json.optJSONObject("currentStep")
        val isResting = json.optBoolean("isResting", false)
        val restSecondsLeft = json.optInt("restSecondsLeft", 0)
        val restTargetSeconds = json.optInt("restTargetSeconds", restSecondsLeft)
        val nextStepLabel = json.optText("nextStepLabel")

        val exerciseName = currentStep?.optText("exerciseName") ?: defaultExerciseName
        val setNumber = currentStep?.optInt("setNumber", 1) ?: 1
        val totalSets = currentStep?.optInt("totalSets", 0) ?: 0
        val exerciseIndex = currentStep?.optInt("exerciseIndex", 0) ?: 0
        val setIndex = currentStep?.optInt("setIndex", 0) ?: 0
        val exerciseId = currentStep?.optText("exerciseId")
        val weightKg = if (currentStep != null && currentStep.has("weightKg") && !currentStep.isNull("weightKg")) {
            currentStep.optDouble("weightKg").takeIf { it.isFinite() }
        } else {
            null
        }
        val reps = if (currentStep != null && currentStep.has("reps") && !currentStep.isNull("reps")) {
            currentStep.optInt("reps")
        } else {
            null
        }

        val previousSet = currentStep?.optJSONObject("previousSet")?.let { previous ->
            val previousWeight = if (previous.has("weightKg") && !previous.isNull("weightKg")) {
                previous.optDouble("weightKg").takeIf { it.isFinite() }
            } else {
                null
            }
            val previousReps = if (previous.has("reps") && !previous.isNull("reps")) {
                previous.optInt("reps")
            } else {
                null
            }
            if (previousWeight == null && previousReps == null) {
                null
            } else {
                WearPreviousSet(weightKg = previousWeight, reps = previousReps)
            }
        }

        val rpe = if (currentStep != null && currentStep.has("rpe") && !currentStep.isNull("rpe")) {
            WearRpe.sanitize(currentStep.optDouble("rpe"))
        } else {
            null
        }

        // Le type de série n'est pas dans le snapshot : conservé tant que la série ne change pas.
        val previous = _uiState.value
        val sameStep = previous.sessionId == sessionId &&
            previous.activeExerciseIndex == exerciseIndex &&
            previous.activeSetIndex == setIndex
        val setType = if (sameStep) previous.setType else WearSetTypes.NORMAL

        val prescriptionLabel = currentStep?.optText("prescriptionLabel")

        val heartRateBpm = if (json.has("heartRateBpm") && !json.isNull("heartRateBpm")) {
            json.optInt("heartRateBpm")
        } else {
            null
        }
        val estimatedKcal = if (json.has("estimatedKcal") && !json.isNull("estimatedKcal")) {
            json.optInt("estimatedKcal")
        } else {
            null
        }

        _uiState.value = WearUiState(
            sessionActive = true,
            title = json.optText("title") ?: defaultSessionTitle,
            exerciseName = exerciseName,
            setNumber = setNumber,
            totalSets = totalSets,
            weightKg = weightKg,
            reps = reps,
            previousSet = previousSet,
            prescriptionLabel = prescriptionLabel,
            heartRateBpm = heartRateBpm,
            estimatedKcal = estimatedKcal,
            isResting = isResting,
            restSecondsLeft = restSecondsLeft,
            restTargetSeconds = restTargetSeconds,
            nextStepLabel = nextStepLabel,
            activeExerciseIndex = exerciseIndex,
            activeSetIndex = setIndex,
            sessionId = sessionId,
            activeExerciseId = exerciseId,
            activeStepIndex = activeStepIndex,
            canGoPrev = activeStepIndex > 0,
            canGoNext = totalSteps > 0 && activeStepIndex < totalSteps - 1,
            rpe = rpe,
            setType = setType,
            // Un snapshot peut venir du cache local : il ne prouve pas que le téléphone est joignable.
            phoneReachable = previous.phoneReachable,
        )

        if (isResting) {
            startLocalRestTimer(restSecondsLeft)
        } else {
            restJob?.cancel()
            restCompleteHapticFired = false
        }
    }

    /** Appui pendant une séance de sport : daté, car le téléphone peut ne le traiter qu'à son réveil. */
    fun sendActivityAction(action: String) {
        val sessionId = _uiState.value.activity?.sessionId ?: return
        val command = JSONObject()
            .put("type", "activity")
            .put("sessionId", sessionId)
            .put("action", action)
            .put("at", System.currentTimeMillis())
        pendingJob?.cancel()
        pendingJob = viewModelScope.launch {
            val sent = repository.sendCommand(command.toString())
            _uiState.value = _uiState.value.copy(commandFailed = !sent, commandPending = false)
            if (!sent) return@launch
            // Tout appui traité fait renvoyer la séance, ce qui annule cette attente.
            delay(PENDING_AFTER_MS)
            _uiState.value = _uiState.value.copy(commandPending = true)
        }
    }

    fun setWeight(weightKg: Double) {
        _uiState.value = _uiState.value.copy(weightKg = weightKg.coerceAtLeast(0.0))
    }

    fun setReps(reps: Int) {
        _uiState.value = _uiState.value.copy(reps = reps.coerceAtLeast(0))
    }

    fun setRpe(rpe: Double?) {
        _uiState.value = _uiState.value.copy(rpe = WearRpe.sanitize(rpe))
    }

    fun cycleSetType() {
        val current = _uiState.value
        _uiState.value = current.copy(setType = WearSetTypes.next(current.setType))
    }

    fun adjustRest(deltaSeconds: Int) {
        sendCommand(
            JSONObject()
                .put("type", "adjustRest")
                .put("deltaSeconds", deltaSeconds),
        )
    }

    fun logSet() {
        val current = _uiState.value
        val command = JSONObject()
            .put("type", "completeStep")
            .put("exerciseIndex", current.activeExerciseIndex)
            .put("setIndex", current.activeSetIndex)
            .put("sessionId", current.sessionId ?: JSONObject.NULL)
            .put("exerciseId", current.activeExerciseId ?: JSONObject.NULL)
            .put("weightKg", current.weightKg)
            .put("reps", current.reps)
            .put("rpe", current.rpe ?: JSONObject.NULL)
            .put("setType", current.setType)

        sendCommand(command)
    }

    fun goToPreviousStep() {
        if (!_uiState.value.canGoPrev) return
        sendCommand(JSONObject().put("type", "prevExercise"))
    }

    fun goToNextStep() {
        if (!_uiState.value.canGoNext) return
        sendCommand(JSONObject().put("type", "nextExercise"))
    }

    fun skipRest() {
        restJob?.cancel()
        restCompleteHapticFired = false
        sendCommand(JSONObject().put("type", "skipRest"))
    }

    private companion object {
        const val PENDING_AFTER_MS = 4_000L
    }

    private fun startLocalRestTimer(seconds: Int) {
        restJob?.cancel()
        // Le téléphone republie le repos toutes les 10 s : ne revibrer que si le repos a été
        // relancé ou prolongé (secondes > 0), pas sur une republication à 0.
        if (seconds > 0) restCompleteHapticFired = false
        val deadline = SystemClock.elapsedRealtime() + seconds.coerceAtLeast(0) * 1000L
        restJob = viewModelScope.launch {
            while (true) {
                val now = SystemClock.elapsedRealtime()
                val remaining = WearRestClock.secondsRemaining(deadline, now)
                _uiState.value = _uiState.value.copy(isResting = true, restSecondsLeft = remaining)
                if (remaining == 0) {
                    if (!restCompleteHapticFired) {
                        restCompleteHapticFired = true
                        WearHaptics.pulseRestComplete(appContext)
                    }
                    break
                }
                delay(WearRestClock.millisUntilNextTick(deadline, now))
            }
        }
    }
}
