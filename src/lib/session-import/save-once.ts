/**
 * Enregistrement en deux temps (création du modèle, puis suite comme l'insertion
 * dans un programme) : si la suite échoue, un nouvel essai réutilise le modèle
 * déjà créé au lieu d'en créer un doublon.
 */
export interface SaveOnce<T> {
  run: (
    create: () => Promise<T>,
    after: (created: T) => Promise<void>,
  ) => Promise<T>;
  /** Valeur déjà créée lors d'un essai précédent, s'il y en a une. */
  saved: () => T | null;
  reset: () => void;
}

export function createSaveOnce<T>(): SaveOnce<T> {
  let saved: T | null = null;
  return {
    async run(create, after) {
      if (saved === null) saved = await create();
      await after(saved);
      return saved;
    },
    saved: () => saved,
    reset() {
      saved = null;
    },
  };
}
