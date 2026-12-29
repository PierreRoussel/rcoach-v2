# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# Keep line numbers for readable Play / Crashlytics stack traces; hide source path.
-keepattributes SourceFile,LineNumberTable,*Annotation*,Signature,InnerClasses,EnclosingMethod
-renamesourcefileattribute SourceFile

# Capacitor annotations: required below Capacitor 8.6.0 in R8 full mode
# (ionic-team/capacitor#8589). Annotation types are read reflectively; without
# this keep, PluginHandle folds to null and permission checks crash/NPE.
# Capacitor 8.6+ ships equivalent consumer rules — this remains harmless.
-keep @interface com.getcapacitor.** { *; }

# Custom Capacitor plugins (reflection + PluginMethod). Capacitor consumer rules
# already keep `* extends Plugin`, but keep explicit package seeds for mapping
# readability and Wear Data Layer / Health Connect entry points.
-keep class com.rcoach.wearbridge.** { *; }
-keep class com.rcoach.healthconnect.** { *; }
-keep class com.rcoach.sessionnotification.** { *; }

# Phone entry activities (manifest-referenced; kept explicitly for clarity).
-keep class com.rcoach.app.MainActivity { *; }
-keep class com.rcoach.app.CapacitorMainActivity { *; }

# Play Billing (shipping consumer rules exist; reinforce for reflection).
-keep class com.android.billingclient.** { *; }
-dontwarn com.android.billingclient.**

# ML Kit barcode / CameraX optional reflective probes.
-dontwarn com.google.mlkit.**
-dontwarn com.google.android.gms.internal.mlkit_vision_barcode.**

# Guava ListenableFuture used by Wear RemoteActivityHelper.
-dontwarn com.google.common.util.concurrent.**
