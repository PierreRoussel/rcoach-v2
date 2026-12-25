# Wear OS — guide de test RCoach

## Distribution (production)

Le module `:wear` est embarqué dans l'AAB phone via `wearApp project(':wear')` (sideload / push compagnon).
Les deux modules partagent `applicationId` `com.rcoach.app` et la même signature release.
Le `versionCode` Wear est décalé (`appVersionCode + wearVersionCodeOffset`) pour le Multi-APK Play.

- **Play Store (Wear OS 3+)** : uploader **deux** artefacts dans la même fiche :
  1. Phone : `:app:bundleRelease` → `app-release.aab`
  2. Montre : `:wear:bundleRelease` (ou `assembleRelease`) → facteur de forme **Wear OS**
- L’install depuis le téléphone (`promptWearAppInstall` → Play Store montre) nécessite l’artefact Wear compatible (ABI + form factor), pas seulement l’AAB phone.
- **Companion** : `standalone = false` — la montre nécessite l’app téléphone pour les séances.

Configurer le form factor **Wear OS** dans la Play Console (captures montre + mention dans la fiche).

### Compatibilité Pixel Watch 2

- Userspace **armeabi-v7a** (32-bit) malgré un SoC 64-bit — le module `:wear` filtre explicitement `armeabi-v7a` + `arm64-v8a` (+ x86/x86_64 émulateurs).
- `minSdk` Wear = 30 (Wear OS 3+) ; Pixel Watch 2 = Wear OS 4/5 (API 33+).
- Packaging JNI legacy (`useLegacyPackaging`) pour l’extraction des `.so` Compose à l’install.

## Prérequis (dev local)

- Android Studio (SDK 36+)
- JDK 17
- Montre Wear OS appairée via l'app Google **Wear OS** (Bluetooth actif), ou émulateur montre appairé au téléphone

### Build release (phone + montre)

```bash
npm run build:android
cd android && ./gradlew :app:bundleRelease :wear:bundleRelease
```

Vérifier les ABI de l’APK montre (Pixel Watch 2 = `armeabi-v7a`) :

```bash
# Après :wear:assembleRelease (ou debug)
unzip -l android/wear/build/outputs/apk/release/wear-release.apk | grep 'lib/'
# Attendu : lib/armeabi-v7a/… et lib/arm64-v8a/…
```

### Itération rapide sur la montre

1. **Désinstallez** toute app `RCoach` / `com.rcoach.app` déjà présente sur la montre (souvent l’APK phone Capacitor).
2. L’icône doit s’appeler **RCoach Montre** (même `applicationId` `com.rcoach.app` que le phone — requis pour le Data Layer).
3. Le téléphone doit avoir l’app `com.rcoach.app` installée et être appairé.

**Important — même `applicationId` :** `./gradlew :wear:installDebug` installe sur **tous** les appareils adb connectés. L’APK montre **remplace** l’APK phone sur le téléphone → écran « Ouvrez une séance » sur le phone. Utilisez les scripts ciblés :

```bash
npm run install:android:wear    # montre uniquement
npm run install:android:phone   # téléphone uniquement
npm run install:android:both    # build web + les deux APK aux bons appareils
```

Android Studio : module **`wear`** + **sélectionnez la montre** dans la liste des devices (pas le téléphone).

#### L’écran montre (« Ouvrez une séance ») s’affiche sur le téléphone

L’APK **wear** a été installé sur le téléphone (même `applicationId`). Réinstallez l’APK phone :

```bash
npm run install:android:phone
```

Puis réinstallez la montre séparément :

```bash
npm run install:android:wear
```

#### Erreur « Activity class {com.rcoach.app.wear/...} does not exist »

L’icône ou Android Studio pointe encore vers l’ancien package debug `com.rcoach.app.wear`. Depuis la correction Data Layer, le module `wear` s’installe sous `com.rcoach.app` (activité `com.rcoach.app.wear.MainActivity`).

```bash
# Sur la montre (remplacer <watch> par l’id adb de la montre)
adb -s <watch> uninstall com.rcoach.app.wear
adb -s <watch> uninstall com.rcoach.app
cd android && ./gradlew :wear:installDebug
```

Relancez **RCoach Montre** depuis le tiroir d’apps (pas un ancien raccourci). Dans Android Studio : Run le module **`wear`**, pas une config figée sur `com.rcoach.app.wear`.

#### Erreur « This app requires a WebView »

Vous avez lancé le module **phone** (`app`) sur la montre. Capacitor nécessite une WebView, absente sur Wear OS. Installez le module **`wear`** (Compose natif).

#### « Montre non appairée » sur le téléphone

L’app Wear OS peut afficher « Connecté » sans que l’API **Wearable** voie encore les nœuds (fréquent sur émulateur).

1. Sur la **montre** (émulateur) : **⋯ → Wear OS → Pair with phone** → choisir l’émulateur téléphone.
2. Sur le **téléphone** : app **Wear OS** → montre **Connectée**.
3. Ouvrez **RCoach Montre** sur la montre, puis **RCoach** sur le téléphone.
4. Rebuild obligatoire après changement du plugin :
   ```bash
   npm run build:android
   ```
   Puis Run `app` (téléphone) et Run `wear` (montre).
5. Logcat téléphone : filtre `WearBridge` — vous devez voir `connected=… capability=…` et `Published workout snapshot`.

La pastille indique trois états : connectée, appairée sans RCoach ouvert, ou non appairée.

### Itération sur le téléphone

```bash
npm run build:android
```

Puis Run module `app` sur le téléphone / émulateur phone.

## Scénarios manuels

1. Démarrer une séance depuis un modèle sur le téléphone.
2. Vérifier que la montre affiche le premier exercice.
3. Valider une série depuis la montre (poids/reps).
4. Vérifier la série sur le téléphone et le timer de repos des deux côtés.
5. Passer le repos depuis la montre.
6. Changer d'exercice sur le téléphone et vérifier la mise à jour montre.
7. Terminer la séance sur le téléphone : la montre revient à l'écran Idle.
8. Couper le Bluetooth 10 s pendant le repos : le timer montre continue.

## Tests automatiques

```bash
npm test
```

Couvre le protocole JSON phone/watch (`src/lib/wear/workout-sync-protocol.test.ts`).

### Émulateurs Wear OS en CI

Le workflow `Wear OS` (`.github/workflows/wear-emulator.yml`) compile les APK **minifiés** et les lance
sur des émulateurs Wear OS 3 à 7 (petit, grand, carré). `scripts/wear-emulator-check.mjs` déroule une
séance complète et échoue au moindre crash. La variante `qa` = `release` + un récepteur qui écrit dans le
Data Layer à la place du téléphone ; ne jamais la publier.

Toujours tester la version minifiée avant un envoi au Play Store : le rejet 1000013 venait d'un crash
absent du build debug. L'appairage Bluetooth réel téléphone ↔ montre n'est pas couvert, voir les
scénarios manuels.

## Limites v1

- Sync disponible uniquement via l'APK Android Capacitor, pas via la PWA navigateur.
- La montre ne démarre/termine pas la séance seule.
- Pas de sync cloud directe montre → Nhost.
