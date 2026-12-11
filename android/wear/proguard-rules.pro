# Wear OS companion module — R8 keep rules for Data Layer + Compose.

-keepattributes SourceFile,LineNumberTable,*Annotation*,Signature,InnerClasses,EnclosingMethod
-renamesourcefileattribute SourceFile

# Manifest / Wearable entry points (services registered for DATA_CHANGED / MESSAGE).
-keep class com.rcoach.app.wear.MainActivity { *; }
-keep class com.rcoach.app.wear.WearWorkoutDataService { *; }
-keep class com.rcoach.app.wear.WearListenerService { *; }
-keep class com.rcoach.app.wear.** { *; }

# Play Services Wearable listeners / callbacks use reflection.
-keep class com.google.android.gms.wearable.** { *; }
-dontwarn com.google.android.gms.wearable.**

# Compose / coroutines: libraries ship consumer rules; silence optional probes.
-dontwarn androidx.compose.**
-dontwarn kotlinx.coroutines.**
