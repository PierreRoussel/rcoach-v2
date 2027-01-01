# Play Store — conformité RCoach

Checklist pour la soumission Google Play (`com.rcoach.app`).

## URLs à renseigner dans Play Console

| Champ | URL |
|-------|-----|
| Politique de confidentialité | https://rcoach.fr/legal/privacy |
| Suppression de compte | https://rcoach.fr/legal/suppression-compte (page publique prérendue ; alias `/suppression-compte`) |
| Données Health Connect (déclaration Santé) | https://rcoach.fr/legal/health-connect |
| Site développeur (optionnel) | https://rcoach.fr |
| Email support | support@rcoach.fr |

## Pages légales in-app / web

- https://rcoach.fr/legal/privacy
- https://rcoach.fr/legal/terms
- https://rcoach.fr/legal/cgv
- https://rcoach.fr/legal/mentions-legales
- https://rcoach.fr/legal/suppression-compte
- https://rcoach.fr/legal/health-connect
- https://rcoach.fr/help
- https://rcoach.fr/about

**Prérequis** : déployer le SPA sur `rcoach.fr` (Cloudflare Pages) avec les variables `VITE_LEGAL_*` et `VITE_SUPPORT_EMAIL` renseignées.

## Data Safety (formulaire Play Console)

Déclarer au minimum :

| Type de données | Collecté | Partagé | Finalité |
|-----------------|----------|---------|----------|
| Email, nom affiché | Oui | Non (sauf sous-traitants) | Compte, support |
| Identifiants de session | Oui | Non | Authentification |
| Données fitness (séances, charges, reps) | Oui | Non | Fonctionnalité cœur |
| Données nutrition | Oui | Non | Journal alimentaire |
| Données santé (Health Connect) | Optionnel | Non | Sync séances Android |
| Interactions avec l'app (étapes d'arrivée, totaux par jour sans identifiant) | Oui | Non | Analyse |
| Journaux de plantage et diagnostics (erreurs regroupées, sans identifiant, 30 jours) | Oui | Non | Analyse |
| Photos (avatar) | Optionnel | Non | Profil |
| Achats in-app | Oui | Google Play | Abonnement Premium |
| Caméra | Optionnel | Non | Scan code-barres nutrition |
| Contenu soumis à l'IA (texte, photos, tableurs de séance ; texte et photos de repas) | Optionnel, à l'initiative de l'utilisateur | Oui — Anthropic (sous-traitant, traitement éphémère) | Import de séance IA, saisie de repas IA |

Sous-traitants à mentionner : Nhost (UE), Cloudflare, Google (OAuth, Play, Health Connect), Stripe (web), **Anthropic (IA, États-Unis)**.

Formulaire Play Console — fonctions IA (audit P0-06) :
- « Photos et vidéos > Photos » (import de séance **et photos de repas**, SPEC-ATH-022) : collectées, **optionnelles**, transmises à un sous-traitant (Anthropic), **non conservées** par RCoach après traitement, finalité « Fonctionnalité de l'application ».
- « Fichiers et documents » (tableurs importés) : idem.
- « Santé et remise en forme > Informations sur la remise en forme » et « Nutrition » : déjà déclarées ; cocher « partagées avec un sous-traitant » pour l'IA.
- Données chiffrées en transit : oui. Suppression à la demande : oui (suppression de compte).

## Suppression de compte

- URL publique (champ Play Console) : https://rcoach.fr/legal/suppression-compte — procédure in-app, connexion web (`/auth/login?returnTo=/app/profile/settings`), demande par email au support (30 jours), données supprimées / conservées. Contenu : `src/content/legal/account-deletion.ts`.
- In-app : Profil → Compte et sécurité → Aide & légal → Supprimer mon compte
- Function `account-delete` (`functions/account-delete`, logique `functions/_account/`) : résilie l'abonnement Stripe actif (échec → compte non supprimé), appelle `delete_my_account()` avec le JWT de l'utilisateur, puis supprime ses fichiers des buckets `avatars` et `feed-photos`. Repli client sur la mutation seule si la function n'est pas déployée (404).
- Google Play : impossible de résilier côté serveur ; la modale de confirmation demande de résilier dans le Play Store (lien direct) si un abonnement Play est en cours.
- RPC : `delete_my_account()` (supprime `auth.users` + cascade données)
- Délai annoncé : 30 jours max (voir politique de confidentialité)

## Health Connect

URL ouverte par l'écran de justification (`ACTION_SHOW_PERMISSIONS_RATIONALE`), dans `android/app/src/main/res/values/strings.xml` (prime sur celle du plugin) :

```
https://rcoach.fr/legal/health-connect
```

Page publique dédiée (`src/content/legal/health-connect.ts`) : données lues/écrites, finalité, stockage, accès, révocation, suppression et export. Liée depuis la politique de confidentialité (§2), la carte Profil → Appareils → Santé Connect et le pied de page du site. Déployer le site **avant** de publier l'APK qui pointe vers cette URL.

Permissions Health Connect déclarées : `WRITE_EXERCISE`, `READ_HEART_RATE`. `READ_EXERCISE` retirée (aucune lecture de séances externes). Le test `src/content/legal/health-connect.test.ts` vérifie que le manifest, le set `healthPermissions` du plugin Kotlin et la page publique listent les mêmes permissions, et qu'aucune permission de lecture n'est déclarée sans `readRecords` correspondant : il remplace la vérification grep de la checklist de release.

| Permission | Écran / fonction qui l'utilise | Justification (Play Console → Santé) |
|------------|--------------------------------|--------------------------------------|
| `android.permission.health.WRITE_EXERCISE` | Fin de séance active (`/app/workout/active`) → `pushWorkoutSession` → `writeExerciseSession` | Enregistre la séance terminée (type musculation, titre, début, fin) pour la retrouver dans les autres applis Health Connect. Exercices, séries et charges ne sont pas envoyés. |
| `android.permission.health.READ_HEART_RATE` | Fin de séance active → `readHeartRateSummary` ; affichée dans le récapitulatif de séance, la fiche client du coach actif, la publication du fil (FC moyenne) et la page d'un lien de partage | FC moyenne, max, par minute et zones cardiaques de la séance, estimation des calories. Lecture bornée au début → fin de la séance. |

Autres permissions Android (manifest fusionné) et permissions déclarées mais non utilisées par leur module : voir l'inventaire de [`docs/specs/conformite-stores-et-accessibilite.md`](specs/conformite-stores-et-accessibilite.md) §1.

Qui voit la FC importée (metadata Hasura, à garder alignée avec la page publique) : l'athlète ; son coach tant que la relation est `active` (sans opt-in séparé, cf. SPEC-RGPD-009) ; ses amis si la séance est publiée dans le fil ; toute personne ayant le lien de partage de la séance. Pas les agents IA (MCP).

Consentement explicite (RGPD art. 9) : case non pré-cochée dans Profil → Santé Connect, exigée à chaque activation ; horodatage dans `profiles.health_data_consent_at` via `record_health_data_consent(p_granted)` (migration `1766051234000_health_data_consent`), remis à NULL à la déconnexion. Les utilisateurs déjà connectés ne sont pas bloqués.

### Play Console (obligatoire pour la beta / prod)

1. Play Console → **Contenu de l'application** → **Santé**
2. Déclarer l'usage de Health Connect : séances d'exercice en **écriture**, fréquence cardiaque en **lecture** (justifications du tableau ci-dessus)
3. Lier la politique de confidentialité (`https://rcoach.fr/legal/privacy` doit répondre **200**) ; `https://rcoach.fr/legal/health-connect` détaille l'usage
4. Déclarer aussi **Suivi des règles** (« Period Tracking ») avant de publier la version qui contient « Mon cycle » (SPEC-ATH-028) : données gardées sur l'appareil, ni collectées ni partagées

Sans cette déclaration, la demande d'autorisations Health Connect peut échouer silencieusement sur les builds Play Store.

### Appareil

- Android 14+ : Health Connect intégré au système
- Android 13 et moins : installer [Health Connect](https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata) depuis le Play Store
- Après mise à jour de l'APK : Profil → Santé Connect → **Connecter**, ou **Gérer les autorisations**

## Variables d'environnement (production)

```bash
VITE_LEGAL_BASE_URL=https://rcoach.fr
VITE_LEGAL_PUBLISHER_NAME=RCoach
VITE_LEGAL_PUBLISHER_ADDRESS=10 Grand Place, 62760 Pas-en-Artois, France
VITE_LEGAL_SIREN=917869810
VITE_LEGAL_SIRET=91786981000015
VITE_LEGAL_VAT_NUMBER=FR20917869810
VITE_SUPPORT_EMAIL=support@rcoach.fr
```

Les valeurs ci-dessus sont aussi définies par défaut dans `src/lib/legal/config.ts` (surchargeables via `.env` en production).

## Signature release Android

### Principe (Play App Signing)

Google Play gère deux clés :

1. **Clé d’upload** (keystore local) — sert uniquement à signer l’AAB que vous uploadez.
2. **Clé de signature d’application** (Google) — signe l’APK distribué aux utilisateurs. Google peut la réinitialiser si la clé d’upload est perdue (avec conditions).

Activez **Play App Signing** lors de la première soumission d’un AAB dans la [Play Console](https://play.google.com/console) → votre app → **Configuration** → **Intégrité de l’application** → **Signature d’application**.

### App Links (email verify / reset)

Fichier servi : `https://rcoach.fr/.well-known/assetlinks.json` (`public/.well-known/assetlinks.json`).

1. Play Console → **Intégrité de l’application** → copier l’empreinte **SHA-256 de la clé de signature d’application** (pas seulement la clé d’upload).
2. L’ajouter dans `sha256_cert_fingerprints` à côté de l’empreinte upload déjà présente.
3. Redéployer le site ; vérifier avec :
   `adb shell pm get-app-links com.rcoach.app`

### 1. Créer le keystore d’upload (une seule fois)

Depuis la racine du dépôt, avec Java/keytool installé :

```bash
keytool -genkeypair -v \
  -keystore android/app/upload-keystore.jks \
  -alias upload \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -storetype JKS
```

Répondez aux questions (nom, organisation, etc.). **Conservez le fichier `.jks` et les mots de passe** dans un coffre (1Password, Bitwarden, etc.) — une perte sans Play App Signing est irréversible.

### 2. Configurer Gradle

```bash
cp android/keystore.properties.example android/keystore.properties
```

Éditez `android/keystore.properties` avec vos vrais mots de passe. Ce fichier est ignoré par git.

`android/app/build.gradle` et `android/wear/build.gradle` chargent `signingConfigs.release` via `android/signing.gradle` si `keystore.properties` existe.

### 3. Builder l’artefact release (flux habituel)

**Un seul AAB** : le module phone embarque Wear via `wearApp project(':wear')` (install compagnon / sideload).

```bash
# Recommandé — exige les secrets d’upload (voir ci-dessous) ou android/keystore.properties local
npm run build:android:release
```

Équivalent manuel :

```bash
npm run build:android
# keystore.properties + app/upload-keystore.jks déjà en place
cd android && ./gradlew :app:bundleRelease
```

Sortie : `android/app/build/outputs/bundle/release/app-release.aab`

#### Secrets cloud / CI (signature)

| Variable | Contenu |
|----------|---------|
| `RCOACH_UPLOAD_KEYSTORE_BASE64` | `.jks` d’upload encodé base64 |
| `RCOACH_UPLOAD_STORE_PASSWORD` | mot de passe du store |
| `RCOACH_UPLOAD_KEY_PASSWORD` | mot de passe de la clé |
| `RCOACH_UPLOAD_KEY_ALIAS` | optionnel, défaut `upload` |

`scripts/android-prepare-signing.mjs` écrit `keystore.properties` + le `.jks` (gitignored).

#### Form factor Wear OS dédié (optionnel, rare)

Pour Play Store Wear OS 3+ (listing montre séparé / Pixel Watch), uploader **en plus** un AAB Wear : même `applicationId` / signature, `versionCode` = `appVersionCode + 1000000`.

```bash
cd android && ./gradlew :wear:bundleRelease
```

- Wear seul : `android/wear/build/outputs/bundle/release/wear-release.aab`

### 4. Première upload Play Console

1. Créer l’application dans la Play Console (`com.rcoach.app`).
2. **Configuration avancée** → **Facteurs de forme** → ajouter **Wear OS** (captures montre + mention « Wear OS » dans la fiche).
3. **Production** ou **Tests internes** → **Créer une version** → uploader `app-release.aab` **et** `wear-release.aab` (form factor Wear OS).
4. Accepter **Play App Signing** quand Google le propose.
5. Télécharger et archiver l’**empreinte SHA-1/SHA-256** de la clé d’upload (utile pour OAuth, Firebase, etc.) :

```bash
keytool -list -v -keystore android/app/upload-keystore.jks -alias upload
```

### CI (optionnel)

En pipeline, ne pas committer le keystore : injecter `keystore.properties` et le fichier `.jks` via secrets (base64), ou utiliser les variables d’environnement Gradle :

```properties
storePassword=${UPLOAD_STORE_PASSWORD}
keyPassword=${UPLOAD_KEY_PASSWORD}
```

(Gradle résout `${…}` depuis l’environnement si configuré.)

## Assets fiche store

Kit Obsidienne/Crème (feature graphic, icône 512, screenshots 1080×1920) :

- Dossier : [`assets/play-store/`](../assets/play-store/) + README
- Régénérer : `node assets/play-store/source/generate.mjs` (nécessite `design-handoff/` local)

## Hors scope dépôt (manuel)

- Fiche store (titre, descriptions FR — coller les PNG du kit ci-dessus dans Play Console)
- Questionnaire classification du contenu
- Data Safety : validation finale dans la console
- Revue juridique des textes CGU / CGV / confidentialité

## Vérifications locales

```bash
npm run verify:routes
npm run build
```

Tester les routes `/legal/*` et `/help` en preview Cloudflare avant soumission.
