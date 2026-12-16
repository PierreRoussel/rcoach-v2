/**
 * Outil agent create_or_update_template — parité avec le modèle actuel (P1-09) :
 * EMOM (session_mode, intervalle, durée, groupes), `scope` (personal/coach),
 * équipement / tracking_mode / notes / superset de ligne, séries complètes
 * (type, durée, distance, RPE, fourchette, tempo, %1RM, AMRAP).
 * Insertion en une seule mutation imbriquée : pas de modèle partiel en cas d'erreur.
 */
import { graphqlUserRequest } from "../../_exercise/hasura.ts";
import {
  BoundsError,
  TEMPLATE_MAX_EXERCISES,
  TEMPLATE_MAX_SETS_PER_EXERCISE,
} from "../bounds.ts";
import type { ToolContext } from "./registry.ts";

/** Équipements acceptés partout ; ez_bar / smith_machine / trap_bar seulement via `equipment_options`. */
const LINE_EQUIPMENT_V1 = new Set([
  "barbell",
  "dumbbell",
  "cable",
  "machine",
  "bodyweight",
  "kettlebell",
  "band",
  "other",
]);

export const TEMPLATE_TRACKING_MODES = [
  "auto",
  "weighted",
  "bodyweight",
  "timed",
  "loaded_timed",
  "cardio",
] as const;
export const TEMPLATE_SET_TYPES = ["normal", "warmup", "failure"] as const;

type TemplateSetInput = {
  set_type?: (typeof TEMPLATE_SET_TYPES)[number];
  reps?: number;
  reps_max?: number;
  weight_kg?: number;
  rest_seconds?: number;
  duration_seconds?: number;
  distance_m?: number;
  target_rpe?: number;
  target_percent_1rm?: number;
  tempo?: string;
  is_amrap?: boolean;
};

export type TemplateExerciseInput = {
  exercise_id: string;
  position: number;
  superset_id?: number;
  emom_group_id?: number;
  equipment?: string;
  tracking_mode?: (typeof TEMPLATE_TRACKING_MODES)[number];
  notes?: string;
  default_rest_seconds?: number;
  sets: TemplateSetInput[];
};

export type TemplateInput = {
  name: string;
  scope: "personal" | "coach";
  default_rest_seconds: number;
  session_mode: "circuit" | "emom";
  emom_interval_seconds: number | null;
  emom_total_minutes: number | null;
  exercises: TemplateExerciseInput[];
};

function num(
  value: unknown,
  min: number,
  max: number,
  label: string,
  integer = true,
) {
  if (value === undefined || value === null) return undefined;
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    (integer && !Number.isInteger(value))
  ) {
    throw new BoundsError(400, `${label} invalide.`);
  }
  if (value < min || value > max) {
    throw new BoundsError(400, `${label} hors bornes (${min}–${max}).`);
  }
  return value;
}

function oneOf<T extends string>(
  value: unknown,
  allowed: readonly T[],
  label: string,
): T | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string" || !allowed.includes(value as T)) {
    throw new BoundsError(400, `${label} invalide (${allowed.join(", ")}).`);
  }
  return value as T;
}

function text(value: unknown, max: number, label: string) {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string")
    throw new BoundsError(400, `${label} invalide.`);
  const trimmed = value.trim();
  if (trimmed.length > max)
    throw new BoundsError(400, `${label} trop long (max ${max}).`);
  return trimmed || undefined;
}

function parseSet(raw: unknown, label: string): TemplateSetInput {
  const s = (raw ?? {}) as Record<string, unknown>;
  const tempo = text(s.tempo, 4, `${label} tempo`);
  if (tempo && !/^[0-9X]{4}$/.test(tempo))
    throw new BoundsError(400, `${label} tempo invalide.`);
  return {
    set_type: oneOf(s.set_type, TEMPLATE_SET_TYPES, `${label} set_type`),
    reps: num(s.reps, 0, 999, `${label} reps`),
    reps_max: num(s.reps_max, 1, 999, `${label} reps_max`),
    weight_kg: num(s.weight_kg, 0, 1000, `${label} weight_kg`, false),
    rest_seconds: num(s.rest_seconds, 0, 900, `${label} rest_seconds`),
    duration_seconds: num(
      s.duration_seconds,
      1,
      36000,
      `${label} duration_seconds`,
    ),
    distance_m: num(s.distance_m, 1, 100000, `${label} distance_m`),
    target_rpe: num(s.target_rpe, 1, 10, `${label} target_rpe`, false),
    target_percent_1rm: num(
      s.target_percent_1rm,
      20,
      110,
      `${label} target_percent_1rm`,
      false,
    ),
    tempo,
    is_amrap: typeof s.is_amrap === "boolean" ? s.is_amrap : undefined,
  };
}

function parseExercises(raw: unknown): TemplateExerciseInput[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new BoundsError(400, "Au moins un exercice est requis.");
  }
  if (raw.length > TEMPLATE_MAX_EXERCISES) {
    throw new BoundsError(
      400,
      `Trop d’exercices (max ${TEMPLATE_MAX_EXERCISES}).`,
    );
  }
  return raw.map((item, index) => {
    if (!item || typeof item !== "object") {
      throw new BoundsError(400, `Exercice #${index + 1} invalide.`);
    }
    const row = item as Record<string, unknown>;
    if (typeof row.exercise_id !== "string" || !row.exercise_id) {
      throw new BoundsError(400, `exercise_id manquant (#${index + 1}).`);
    }
    const sets = Array.isArray(row.sets) ? row.sets : [];
    if (sets.length > TEMPLATE_MAX_SETS_PER_EXERCISE) {
      throw new BoundsError(
        400,
        `Trop de séries sur l’exercice #${index + 1} (max ${TEMPLATE_MAX_SETS_PER_EXERCISE}).`,
      );
    }
    const label = `Exercice #${index + 1}`;
    return {
      exercise_id: row.exercise_id,
      position: typeof row.position === "number" ? row.position : index,
      superset_id: num(row.superset_id, 1, 999, `${label} superset_id`),
      emom_group_id: num(row.emom_group_id, 1, 999, `${label} emom_group_id`),
      equipment: text(row.equipment, 40, `${label} equipment`)?.toLowerCase(),
      tracking_mode: oneOf(
        row.tracking_mode,
        TEMPLATE_TRACKING_MODES,
        `${label} tracking_mode`,
      ),
      notes: text(row.notes, 500, `${label} notes`),
      default_rest_seconds: num(
        row.default_rest_seconds,
        0,
        900,
        `${label} default_rest_seconds`,
      ),
      sets: sets.map((set, setIndex) =>
        parseSet(set, `${label}, série ${setIndex + 1} :`),
      ),
    };
  });
}

export function parseTemplateArgs(
  args: Record<string, unknown>,
): TemplateInput {
  const name = typeof args.name === "string" ? args.name.trim() : "";
  if (!name) {
    throw new BoundsError(400, "Nom de template requis.");
  }
  if (name.length > 120)
    throw new BoundsError(400, "Nom de template trop long (max 120).");
  const sessionMode =
    oneOf(args.session_mode, ["circuit", "emom"] as const, "session_mode") ??
    "circuit";
  const emom = sessionMode === "emom";
  return {
    name,
    scope:
      oneOf(args.scope, ["personal", "coach"] as const, "scope") ?? "personal",
    default_rest_seconds:
      num(args.default_rest_seconds, 0, 900, "default_rest_seconds") ?? 90,
    session_mode: sessionMode,
    emom_interval_seconds: emom
      ? (num(args.emom_interval_seconds, 10, 600, "emom_interval_seconds") ??
        60)
      : null,
    emom_total_minutes: emom
      ? (num(args.emom_total_minutes, 1, 180, "emom_total_minutes") ?? 12)
      : null,
    exercises: parseExercises(args.exercises),
  };
}

function compact<T extends Record<string, unknown>>(object: T) {
  return Object.fromEntries(
    Object.entries(object).filter(([, value]) => value !== undefined),
  );
}

/** Objet `workout_templates_insert_input` imbriqué (une seule mutation, atomique). */
export function buildTemplateInsertObject(input: TemplateInput) {
  return {
    name: input.name,
    scope: input.scope,
    default_rest_seconds: input.default_rest_seconds,
    session_mode: input.session_mode,
    emom_interval_seconds: input.emom_interval_seconds,
    emom_total_minutes: input.emom_total_minutes,
    workout_template_exercises: {
      data: input.exercises.map((exercise) =>
        compact({
          exercise_id: exercise.exercise_id,
          sort_order: exercise.position,
          superset_id: exercise.superset_id,
          emom_group_id: exercise.emom_group_id,
          equipment: exercise.equipment,
          tracking_mode: exercise.tracking_mode,
          notes: exercise.notes,
          default_rest_seconds: exercise.default_rest_seconds,
          workout_template_sets: {
            data: exercise.sets.map((set, setIndex) =>
              compact({
                set_index: setIndex,
                ...set,
                set_type: set.set_type ?? "normal",
              }),
            ),
          },
        }),
      ),
    },
  };
}

export async function runCreateOrUpdateTemplate(
  ctx: ToolContext,
  args: Record<string, unknown>,
): Promise<unknown> {
  const input = parseTemplateArgs(args);
  const dryRun = args.dry_run !== false;
  const object = buildTemplateInsertObject(input);

  if (dryRun) {
    return { preview: { ...object, dry_run: true }, persisted: false };
  }

  // Équipement par ligne : celui demandé, sinon celui du catalogue.
  const catalog = await graphqlUserRequest<{
    exercises: Array<{
      id: string;
      equipment: string | null;
      equipment_options: string[] | null;
    }>;
  }>(
    `query AgentTemplateExerciseEquipment($ids: [uuid!]!) {
      exercises(where: { id: { _in: $ids } }) {
        id
        equipment
        equipment_options
      }
    }`,
    ctx.accessToken,
    { ids: [...new Set(input.exercises.map((ex) => ex.exercise_id))] },
  );
  const catalogById = new Map(
    catalog.exercises.map((exercise) => [exercise.id, exercise]),
  );
  /** Équipement demandé seulement s'il est connu ; v2 seulement s'il est dans les options. */
  const lineEquipment = (ex: TemplateExerciseInput) => {
    const exercise = catalogById.get(ex.exercise_id);
    const fallback = exercise?.equipment ?? "other";
    const requested = ex.equipment;
    if (!requested) return fallback;
    if (exercise?.equipment_options?.includes(requested)) return requested;
    return LINE_EQUIPMENT_V1.has(requested) ? requested : fallback;
  };

  // Modèle + lignes en une seule mutation imbriquée : pas de modèle vide si les lignes échouent.
  const template = await graphqlUserRequest<{
    insert_workout_templates_one: { id: string; name: string };
  }>(
    `mutation AgentInsertTemplate($object: workout_templates_insert_input!) {
      insert_workout_templates_one(object: $object) {
        id
        name
      }
    }`,
    ctx.accessToken,
    {
      object: {
        ...object,
        workout_template_exercises: {
          data: object.workout_template_exercises.data.map((row, i) => ({
            ...row,
            equipment: lineEquipment(input.exercises[i]),
          })),
        },
      },
    },
  );

  return {
    template: template.insert_workout_templates_one,
    persisted: true,
  };
}
