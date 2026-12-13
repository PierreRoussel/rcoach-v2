# RCoach iOS (Capacitor)

Le projet Xcode est dans `ios/App/App.xcodeproj`.

**Ce dépôt Linux ne compile pas iOS.** Sur un Mac : Xcode 16+, CocoaPods, compte Apple Developer — étapes exactes dans le store `docs/ios-app-store.md`.

```bash
npm run build:ios
npx cap open ios
```

Ne pas committer `ios/App/App/public`, `Pods`, ni les fichiers générés listés dans `ios/.gitignore`.
