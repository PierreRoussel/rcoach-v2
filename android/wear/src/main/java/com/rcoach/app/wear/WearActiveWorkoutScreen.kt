package com.rcoach.app.wear

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.layout.widthIn
import android.view.HapticFeedbackConstants
import androidx.compose.runtime.DisposableEffect
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalView
import androidx.wear.compose.material.Scaffold
import androidx.wear.compose.material.Vignette
import androidx.wear.compose.material.VignettePosition
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.wear.compose.foundation.lazy.ScalingLazyColumn
import androidx.wear.compose.foundation.lazy.rememberScalingLazyListState
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.wear.compose.material.ButtonDefaults
import androidx.wear.compose.material.Chip
import androidx.wear.compose.material.CompactButton
import androidx.wear.compose.material.CompactChip
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.wear.compose.material.MaterialTheme
import androidx.wear.compose.material.PositionIndicator
import androidx.wear.compose.material.Text
import kotlinx.coroutines.delay
import java.text.DecimalFormat
import java.text.DecimalFormatSymbols
import java.util.Locale
import kotlin.math.roundToInt

private val WearBackground = Color.Black
private val WearBlue = Color(0xFF3B82F6)
private val WearBoxBackground = Color(0xFF1C1C1E)
private val WearMuted = Color(0xFF8E8E93)
// Consignes / RPE (définition perdue en #36 alors que la couleur restait utilisée).
private val WearGold = Color(0xFFD4A84B)
// Alerte (téléphone injoignable) : orange lisible sur fond noir.
private val WearWarning = Color(0xFFFFB74D)

private enum class PickerMode {
    None,
    Weight,
    Reps,
    Rpe,
}

private val WearRoundHorizontalPadding = 18.dp
private val WearRoundTopPadding = 20.dp
private val WearRoundBottomPadding = 18.dp

@Composable
private fun Modifier.wearRoundSafePadding(): Modifier {
    val screenWidth = LocalConfiguration.current.screenWidthDp.dp
    val horizontal = maxOf(WearRoundHorizontalPadding, screenWidth * 0.14f)
    return this.padding(
        start = horizontal,
        end = horizontal,
        top = WearRoundTopPadding,
        bottom = WearRoundBottomPadding,
    )
}

@Composable
fun WearActiveWorkoutScreen(
    state: WearUiState,
    onWeightChange: (Double) -> Unit,
    onRepsChange: (Int) -> Unit,
    onRpeChange: (Double?) -> Unit,
    onCycleSetType: () -> Unit,
    onLogSet: () -> Unit,
    onPrevStep: () -> Unit,
    onNextStep: () -> Unit,
) {
    var pickerMode by remember { mutableStateOf(PickerMode.None) }

    when (pickerMode) {
        PickerMode.Weight -> PickerFrame {
            WeightPickerOverlay(
                currentWeight = state.weightKg,
                onConfirm = { weight ->
                    onWeightChange(weight)
                    pickerMode = PickerMode.None
                },
                onDismiss = { pickerMode = PickerMode.None },
            )
        }

        PickerMode.Reps -> PickerFrame {
            RepsPickerOverlay(
                currentReps = state.reps,
                onConfirm = { reps ->
                    onRepsChange(reps)
                    pickerMode = PickerMode.None
                },
                onDismiss = { pickerMode = PickerMode.None },
            )
        }

        PickerMode.Rpe -> PickerFrame {
            RpePickerOverlay(
                currentRpe = state.rpe,
                onConfirm = { rpe ->
                    onRpeChange(rpe)
                    pickerMode = PickerMode.None
                },
                onDismiss = { pickerMode = PickerMode.None },
            )
        }

        PickerMode.None -> ActiveWorkoutContent(
            state = state,
            onWeightTap = { pickerMode = PickerMode.Weight },
            onRepsTap = { pickerMode = PickerMode.Reps },
            onRpeTap = { pickerMode = PickerMode.Rpe },
            onCycleSetType = onCycleSetType,
            onLogSet = onLogSet,
            onPrevStep = onPrevStep,
            onNextStep = onNextStep,
        )
    }
}

@Composable
private fun PickerFrame(content: @Composable () -> Unit) {
    Scaffold(
        vignette = { Vignette(vignettePosition = VignettePosition.TopAndBottom) },
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(WearBackground)
                .wearRoundSafePadding(),
        ) {
            content()
        }
    }
}

@Composable
private fun ActiveWorkoutContent(
    state: WearUiState,
    onWeightTap: () -> Unit,
    onRepsTap: () -> Unit,
    onRpeTap: () -> Unit,
    onCycleSetType: () -> Unit,
    onLogSet: () -> Unit,
    onPrevStep: () -> Unit,
    onNextStep: () -> Unit,
) {
    val stepKey = "${state.activeExerciseIndex}-${state.activeSetIndex}-${state.setNumber}"
    var navDirection by remember { mutableIntStateOf(0) }
    var lastStepIndex by remember { mutableIntStateOf(state.activeStepIndex) }

    LaunchedEffect(state.activeStepIndex) {
        if (state.activeStepIndex != lastStepIndex && navDirection == 0) {
            navDirection = if (state.activeStepIndex > lastStepIndex) 1 else -1
        }
        lastStepIndex = state.activeStepIndex
    }

    LaunchedEffect(stepKey) {
        delay(320)
        navDirection = 0
    }

    // Contenu défilable : sur petit écran rond (192dp) ou avec une grande taille de police,
    // rien n'est tronqué, l'utilisateur fait défiler (doigt ou couronne).
    WearScrollableScreen {
        if (state.commandFailed) {
            item { CommandFailedBanner() }
        }
        item {
            AnimatedContent(
                targetState = stepKey,
                modifier = Modifier.fillMaxWidth(),
                transitionSpec = {
                    val towardsNext = navDirection >= 0
                    val enterOffset: (Int) -> Int = { width -> if (towardsNext) width else -width }
                    val exitOffset: (Int) -> Int = { width -> if (towardsNext) -width else width }
                    (slideInHorizontally(animationSpec = tween(280), initialOffsetX = enterOffset) +
                        fadeIn(animationSpec = tween(220))) togetherWith
                        (slideOutHorizontally(animationSpec = tween(280), targetOffsetX = exitOffset) +
                            fadeOut(animationSpec = tween(220)))
                },
                label = "wearStepCarousel",
            ) {
                WorkoutStepPanel(
                    state = state,
                    onWeightTap = onWeightTap,
                    onRepsTap = onRepsTap,
                    onRpeTap = onRpeTap,
                    onCycleSetType = onCycleSetType,
                )
            }
        }

        item {
            BottomActionBar(
                canGoPrev = state.canGoPrev,
                canGoNext = state.canGoNext,
                onLogSet = onLogSet,
                onPrevStep = {
                    navDirection = -1
                    onPrevStep()
                },
                onNextStep = {
                    navDirection = 1
                    onNextStep()
                },
            )
        }
    }
}

/**
 * Liste défilable adaptée aux écrans ronds : marges latérales proportionnelles à la largeur
 * (zone sûre du cercle), marges haute/basse pour que le premier et le dernier élément puissent
 * être centrés, défilement couronne (focus automatique dans wear-compose 1.4).
 */
@Composable
internal fun WearScrollableScreen(
    content: androidx.wear.compose.foundation.lazy.ScalingLazyListScope.() -> Unit,
) {
    val listState = rememberScalingLazyListState(initialCenterItemIndex = 0)
    val screenWidth = LocalConfiguration.current.screenWidthDp.dp
    val horizontal = maxOf(WearRoundHorizontalPadding, screenWidth * 0.1f)
    Scaffold(
        modifier = Modifier.background(WearBackground),
        positionIndicator = { PositionIndicator(scalingLazyListState = listState) },
    ) {
        ScalingLazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .background(WearBackground),
            state = listState,
            // Pas d'auto-centrage : la liste démarre en haut, le contenu long reste lisible.
            autoCentering = null,
            contentPadding = PaddingValues(
                start = horizontal,
                end = horizontal,
                top = WearRoundTopPadding,
                bottom = WearRoundBottomPadding,
            ),
            verticalArrangement = Arrangement.spacedBy(6.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            content = content,
        )
    }
}

@Composable
private fun WorkoutStepPanel(
    state: WearUiState,
    onWeightTap: () -> Unit,
    onRepsTap: () -> Unit,
    onRpeTap: () -> Unit,
    onCycleSetType: () -> Unit,
) {
    Column(
        modifier = Modifier.fillMaxWidth(),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        // Texte sur plusieurs lignes (plus de marquee sur une seule ligne qui coupait le texte).
        Text(
            text = state.exerciseName,
            modifier = Modifier.fillMaxWidth(),
            color = Color.White,
            fontSize = 14.sp,
            fontWeight = FontWeight.SemiBold,
            textAlign = TextAlign.Center,
            maxLines = 3,
            overflow = TextOverflow.Ellipsis,
        )

        state.prescriptionLabel?.let { label ->
            Text(
                text = label,
                modifier = Modifier.fillMaxWidth().padding(top = 2.dp),
                color = WearGold,
                fontSize = 12.sp,
                fontWeight = FontWeight.Medium,
                textAlign = TextAlign.Center,
                maxLines = 3,
                overflow = TextOverflow.Ellipsis,
            )
        }

        Spacer(modifier = Modifier.height(4.dp))

        StatsRow(
            setNumber = state.setNumber,
            totalSets = state.totalSets,
            heartRateBpm = state.heartRateBpm,
            estimatedKcal = state.estimatedKcal,
        )

        Spacer(modifier = Modifier.height(6.dp))

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally),
        ) {
            ValueBox(
                label = stringResource(R.string.wear_label_kg),
                value = formatWeight(state.weightKg),
                valueColor = WearBlue,
                onClick = onWeightTap,
                modifier = Modifier.weight(1f),
            )
            ValueBox(
                label = stringResource(R.string.wear_label_reps),
                value = state.reps?.toString() ?: "-",
                valueColor = Color.White,
                onClick = onRepsTap,
                modifier = Modifier.weight(1f),
            )
        }

        Spacer(modifier = Modifier.height(6.dp))

        // P2-07 : RPE et type de série éditables au poignet.
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally),
            verticalAlignment = Alignment.Bottom,
        ) {
            ValueBox(
                label = stringResource(R.string.wear_label_rpe),
                value = state.rpe?.let { formatRpe(it) } ?: stringResource(R.string.wear_rpe_none),
                valueColor = WearGold,
                onClick = onRpeTap,
                modifier = Modifier.weight(1f),
            )
            SetTypeBox(
                setType = state.setType,
                onClick = onCycleSetType,
                modifier = Modifier.weight(1f),
            )
        }

        Spacer(modifier = Modifier.height(4.dp))

        PreviousSetLine(previousSet = state.previousSet)
    }
}

@Composable
private fun SetTypeBox(
    setType: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val label = when (setType) {
        WearSetTypes.WARMUP -> stringResource(R.string.wear_set_type_warmup)
        WearSetTypes.FAILURE -> stringResource(R.string.wear_set_type_failure)
        else -> stringResource(R.string.wear_set_type_normal)
    }
    val changeLabel = stringResource(R.string.wear_set_type_change)
    Box(
        modifier = modifier
            .clip(RoundedCornerShape(12.dp))
            .background(WearBoxBackground)
            .clickable(role = Role.Button, onClick = onClick)
            .semantics { contentDescription = "$changeLabel : $label" }
            .padding(vertical = 8.dp, horizontal = 4.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = label,
            color = if (setType == WearSetTypes.NORMAL) Color.White else WearGold,
            fontSize = 12.sp,
            fontWeight = FontWeight.SemiBold,
            textAlign = TextAlign.Center,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun StatsRow(
    setNumber: Int,
    totalSets: Int,
    heartRateBpm: Int?,
    estimatedKcal: Int?,
) {
    // FlowRow : passe à la ligne au lieu de couper quand la police système est agrandie.
    FlowRow(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
        verticalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        // Symboles visuels (♥, 🔥, 2/4) remplacés par une phrase pour le lecteur d'écran.
        val setDescription = if (totalSets > 0) {
            stringResource(R.string.wear_set_progress_a11y, setNumber, totalSets)
        } else {
            stringResource(R.string.wear_set_label, setNumber)
        }
        val heartDescription = heartRateBpm?.let { stringResource(R.string.wear_heart_rate_a11y, it) }
            ?: stringResource(R.string.wear_heart_rate_missing_a11y)
        val kcalDescription = estimatedKcal?.let { stringResource(R.string.wear_kcal_a11y, it) }
            ?: stringResource(R.string.wear_kcal_missing_a11y)
        Text(
            text = if (totalSets > 0) "$setNumber/$totalSets" else setNumber.toString(),
            modifier = Modifier.clearAndSetSemantics { contentDescription = setDescription },
            color = Color.White,
            fontSize = 13.sp,
            fontWeight = FontWeight.Medium,
        )
        Text(
            text = "♥ ${heartRateBpm ?: "-"}",
            modifier = Modifier.clearAndSetSemantics { contentDescription = heartDescription },
            color = Color.White,
            fontSize = 13.sp,
        )
        Text(
            text = "🔥 ${estimatedKcal ?: "-"}",
            modifier = Modifier.clearAndSetSemantics { contentDescription = kcalDescription },
            color = Color.White,
            fontSize = 13.sp,
        )
    }
}

@Composable
private fun ValueBox(
    label: String,
    value: String,
    valueColor: Color,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val description = stringResource(R.string.wear_value_a11y, label, value)
    val editLabel = stringResource(R.string.wear_edit_value)
    Column(
        // Lecteur d'écran : « Kg : 60,0 », action « Modifier » (libellé et valeur lus ensemble).
        modifier = modifier
            .clickable(onClickLabel = editLabel, role = Role.Button, onClick = onClick)
            .clearAndSetSemantics {
                contentDescription = description
                role = Role.Button
            },
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(
            text = label,
            color = WearBlue,
            fontSize = 11.sp,
            fontWeight = FontWeight.Medium,
            textAlign = TextAlign.Center,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
        )
        Spacer(modifier = Modifier.height(2.dp))
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(12.dp))
                .background(WearBoxBackground)
                .padding(vertical = 6.dp, horizontal = 4.dp),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                text = value,
                color = valueColor,
                fontSize = 18.sp,
                fontWeight = FontWeight.Bold,
                textAlign = TextAlign.Center,
                maxLines = 1,
            )
        }
    }
}

@Composable
private fun PreviousSetLine(previousSet: WearPreviousSet?) {
    val text = when {
        previousSet == null -> null
        previousSet.weightKg != null && previousSet.reps != null ->
            stringResource(
                R.string.wear_previous_set,
                formatWeightCompact(previousSet.weightKg),
                previousSet.reps.toString(),
            )
        previousSet.weightKg != null ->
            stringResource(R.string.wear_previous_set_weight_only, formatWeightCompact(previousSet.weightKg))
        previousSet.reps != null ->
            stringResource(R.string.wear_previous_set_reps_only, previousSet.reps.toString())
        else -> null
    }

    if (text != null) {
        Text(
            text = text,
            color = WearMuted,
            fontSize = 10.sp,
            textAlign = TextAlign.Center,
            modifier = Modifier.fillMaxWidth(),
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

@Composable
private fun BottomActionBar(
    modifier: Modifier = Modifier,
    canGoPrev: Boolean,
    canGoNext: Boolean,
    onLogSet: () -> Unit,
    onPrevStep: () -> Unit,
    onNextStep: () -> Unit,
) {
    Row(
        modifier = modifier
            .fillMaxWidth()
            .padding(bottom = 2.dp),
        horizontalArrangement = Arrangement.SpaceEvenly,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        NavArrow(
            symbol = "‹",
            description = stringResource(R.string.wear_prev_step),
            enabled = canGoPrev,
            onClick = onPrevStep,
        )

        val logSetLabel = stringResource(R.string.wear_log_set)
        val view = LocalView.current
        Box(
            modifier = Modifier
                .size(48.dp)
                .clip(CircleShape)
                .background(WearBlue)
                .clickable(role = Role.Button) {
                    // Retour haptique de confirmation (respecte les réglages système).
                    view.performHapticFeedback(HapticFeedbackConstants.CONFIRM)
                    onLogSet()
                }
                .clearAndSetSemantics {
                    contentDescription = logSetLabel
                    role = Role.Button
                },
            contentAlignment = Alignment.Center,
        ) {
            Text(
                text = "✓",
                color = Color.White,
                fontSize = 22.sp,
                fontWeight = FontWeight.Bold,
            )
        }

        NavArrow(
            symbol = "›",
            description = stringResource(R.string.wear_next_step),
            enabled = canGoNext,
            onClick = onNextStep,
        )
    }
}

@Composable
private fun NavArrow(
    symbol: String,
    description: String,
    enabled: Boolean,
    onClick: () -> Unit,
) {
    // Cible tactile 48 dp (recommandation Wear OS), symbole inchangé visuellement.
    Box(
        modifier = Modifier
            .size(48.dp)
            .clip(CircleShape)
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick)
            .semantics { contentDescription = description },
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = symbol,
            modifier = Modifier.clearAndSetSemantics {},
            color = if (enabled) Color.White else WearMuted,
            fontSize = 26.sp,
            fontWeight = FontWeight.Medium,
        )
    }
}

@Composable
private fun WeightPickerOverlay(
    currentWeight: Double?,
    onConfirm: (Double) -> Unit,
    onDismiss: () -> Unit,
) {
    val weights = remember {
        (0..400).map { index -> index * 0.5 }
    }
    val initialIndex = remember(currentWeight) {
        val target = currentWeight ?: 0.0
        weights.indices.minByOrNull { index ->
            kotlin.math.abs(weights[index] - target)
        } ?: 0
    }
    val listState = rememberScalingLazyListState(initialCenterItemIndex = initialIndex)

    PickerOverlay(
        title = stringResource(R.string.wear_label_kg),
        listState = listState,
        itemCount = weights.size,
        itemLabel = { index -> formatWeight(weights[index]) },
        onConfirm = {
            val index = listState.centerItemIndex.coerceIn(0, weights.lastIndex)
            onConfirm(weights[index])
        },
        onDismiss = onDismiss,
    )
}

@Composable
private fun RepsPickerOverlay(
    currentReps: Int?,
    onConfirm: (Int) -> Unit,
    onDismiss: () -> Unit,
) {
    val repsValues = remember { (0..100).toList() }
    val initialIndex = (currentReps ?: 0).coerceIn(0, repsValues.lastIndex)
    val listState = rememberScalingLazyListState(initialCenterItemIndex = initialIndex)

    PickerOverlay(
        title = stringResource(R.string.wear_label_reps),
        listState = listState,
        itemCount = repsValues.size,
        itemLabel = { index -> repsValues[index].toString() },
        onConfirm = {
            val index = listState.centerItemIndex.coerceIn(0, repsValues.lastIndex)
            onConfirm(repsValues[index])
        },
        onDismiss = onDismiss,
    )
}

@Composable
private fun RpePickerOverlay(
    currentRpe: Double?,
    onConfirm: (Double?) -> Unit,
    onDismiss: () -> Unit,
) {
    // Index 0 = non renseigné, puis 1 à 10 par pas de 0,5.
    val noneLabel = stringResource(R.string.wear_rpe_none)
    val values: List<Double?> = remember { listOf<Double?>(null) + WearRpe.VALUES }
    val initialIndex = remember(currentRpe) {
        values.indexOf(currentRpe).takeIf { it >= 0 } ?: values.indexOf(8.0)
    }
    val listState = rememberScalingLazyListState(initialCenterItemIndex = initialIndex)

    PickerOverlay(
        title = stringResource(R.string.wear_label_rpe),
        listState = listState,
        itemCount = values.size,
        itemLabel = { index -> values[index]?.let { formatRpe(it) } ?: noneLabel },
        onConfirm = {
            val index = listState.centerItemIndex.coerceIn(0, values.lastIndex)
            onConfirm(values[index])
        },
        onDismiss = onDismiss,
    )
}

@Composable
private fun PickerOverlay(
    title: String,
    listState: androidx.wear.compose.foundation.lazy.ScalingLazyListState,
    itemCount: Int,
    itemLabel: (Int) -> String,
    onConfirm: () -> Unit,
    onDismiss: () -> Unit,
) {
    Column(
        modifier = Modifier.fillMaxSize(),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(
            text = title,
            color = WearBlue,
            fontSize = 14.sp,
            fontWeight = FontWeight.SemiBold,
            textAlign = TextAlign.Center,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )

        Spacer(modifier = Modifier.height(4.dp))

        ScalingLazyColumn(
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth(),
            state = listState,
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            items(itemCount) { index ->
                val isSelected = index == listState.centerItemIndex
                Text(
                    text = itemLabel(index),
                    color = if (isSelected) Color.White else WearMuted,
                    fontSize = if (isSelected) 24.sp else 16.sp,
                    fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Normal,
                    modifier = Modifier.padding(vertical = 6.dp),
                )
            }
        }

        Row(
            modifier = Modifier.padding(top = 2.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp, Alignment.CenterHorizontally),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            val cancelLabel = stringResource(R.string.wear_picker_cancel)
            val confirmLabel = stringResource(R.string.wear_picker_confirm)
            CompactButton(
                onClick = onDismiss,
                colors = ButtonDefaults.secondaryButtonColors(),
                modifier = Modifier.semantics { contentDescription = cancelLabel },
            ) {
                Text("✕", maxLines = 1, modifier = Modifier.clearAndSetSemantics {})
            }
            CompactButton(
                onClick = onConfirm,
                modifier = Modifier.semantics { contentDescription = confirmLabel },
            ) {
                Text("✓", maxLines = 1, modifier = Modifier.clearAndSetSemantics {})
            }
        }
    }
}

/** Écran d'attente : aucune séance en cours, ou téléphone hors de portée. */
@Composable
fun WearIdleScreen(phoneReachable: Boolean) {
    val title = if (phoneReachable) R.string.wear_idle_message else R.string.wear_phone_disconnected
    val hint = if (phoneReachable) R.string.wear_idle_hint else R.string.wear_phone_disconnected_hint
    WearScrollableScreen {
        item {
            Text(
                stringResource(title),
                modifier = Modifier.fillMaxWidth(),
                textAlign = TextAlign.Center,
                color = if (phoneReachable) Color.White else WearWarning,
                fontWeight = FontWeight.SemiBold,
            )
        }
        item {
            Text(
                stringResource(hint),
                modifier = Modifier.fillMaxWidth(),
                textAlign = TextAlign.Center,
                color = WearMuted,
                fontSize = 12.sp,
            )
        }
    }
}

@Composable
private fun CommandFailedBanner() {
    Text(
        text = stringResource(R.string.wear_command_failed),
        modifier = Modifier.fillMaxWidth(),
        color = WearWarning,
        fontSize = 12.sp,
        fontWeight = FontWeight.Medium,
        textAlign = TextAlign.Center,
        maxLines = 3,
        overflow = TextOverflow.Ellipsis,
    )
}

@Composable
fun WearRestScreen(
    restSecondsLeft: Int,
    nextStepLabel: String?,
    commandFailed: Boolean,
    onAdjustRest: (Int) -> Unit,
    onSkipRest: () -> Unit,
) {
    // Écran maintenu allumé pendant le repos seulement (durée bornée) pour suivre le décompte ;
    // la vibration de fin de repos prévient de toute façon si le poignet est baissé.
    val view = LocalView.current
    DisposableEffect(view) {
        view.keepScreenOn = true
        onDispose { view.keepScreenOn = false }
    }
    WearScrollableScreen {
        if (commandFailed) {
            item { CommandFailedBanner() }
        }
        item {
            Text(
                stringResource(R.string.wear_rest_label, WearRestClock.format(restSecondsLeft)),
                modifier = Modifier.fillMaxWidth(),
                textAlign = TextAlign.Center,
                color = Color.White,
                style = MaterialTheme.typography.title2,
            )
        }
        nextStepLabel?.let { label ->
            item {
                Text(
                    stringResource(R.string.wear_next_up),
                    modifier = Modifier.fillMaxWidth(),
                    textAlign = TextAlign.Center,
                    color = WearBlue,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Medium,
                )
            }
            item {
                Text(
                    label,
                    modifier = Modifier.fillMaxWidth(),
                    textAlign = TextAlign.Center,
                    color = WearMuted,
                    maxLines = 4,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
        item {
            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                val minusLabel = stringResource(R.string.wear_rest_minus_a11y)
                val plusLabel = stringResource(R.string.wear_rest_plus_a11y)
                CompactChip(
                    onClick = { onAdjustRest(-15) },
                    modifier = Modifier.semantics { contentDescription = minusLabel },
                    label = { Text(stringResource(R.string.wear_rest_minus), maxLines = 1) },
                )
                CompactChip(
                    onClick = { onAdjustRest(15) },
                    modifier = Modifier.semantics { contentDescription = plusLabel },
                    label = { Text(stringResource(R.string.wear_rest_plus), maxLines = 1) },
                )
            }
        }
        item {
            Chip(
                onClick = onSkipRest,
                modifier = Modifier.fillMaxWidth(),
                label = {
                    Text(
                        stringResource(R.string.wear_skip_rest),
                        modifier = Modifier.fillMaxWidth(),
                        textAlign = TextAlign.Center,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                    )
                },
            )
        }
    }
}

private fun formatWeight(weightKg: Double?): String {
    if (weightKg == null) return "-"
    val symbols = DecimalFormatSymbols(Locale.FRANCE)
    val formatter = DecimalFormat("#0.0", symbols)
    return formatter.format(weightKg)
}

private fun formatRpe(rpe: Double): String {
    return if (rpe == Math.floor(rpe)) rpe.toInt().toString() else rpe.toString().replace('.', ',')
}

private fun formatWeightCompact(weightKg: Double): String {
    val rounded = (weightKg * 2).roundToInt() / 2.0
    return if (rounded == rounded.roundToInt().toDouble()) {
        "${rounded.roundToInt()} kg"
    } else {
        "${formatWeight(rounded)} kg"
    }
}
