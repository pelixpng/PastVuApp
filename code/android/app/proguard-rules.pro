# Add project specific ProGuard rules here.
# By default, the flags in this file are appended to flags specified
# in /usr/local/Cellar/android-sdk/24.3.3/tools/proguard/proguard-android.txt
# You can edit the include path and order by changing the proguardFiles
# directive in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# react-native-reanimated
-keep class com.swmansion.reanimated.** { *; }
-keep class com.facebook.react.turbomodule.** { *; }

# Add any project specific keep options here:

# @generated begin expo-build-properties - expo prebuild (DO NOT MODIFY)
# React Native view managers of the Yandex map fork are looked up by name.
-keep class com.yamaplite.** { *; }
# MMKV and the app's own Expo modules are called from native/JSI code.
-keep class com.margelo.** { *; }
-keep class expo.modules.applocale.** { *; }
-keep class expo.modules.appkeys.** { *; }
-keep class expo.modules.screencapture.** { *; }
-keep class expo.modules.windowregion.** { *; }
-keep class expo.modules.placesui.** { *; }
-keep class expo.modules.colorizer.** { *; }
# ONNX Runtime's Java classes are created and read from its native library.
-keep class ai.onnxruntime.** { *; }
# expo-camera is built from source with the barcode and document scanners disabled: their
# ML Kit references stay in the bytecode but are never reached.
-dontwarn com.google.mlkit.**
# WorkManager (pulled in by react-native-maps) creates its Room database and input mergers by
# reflection at app start. Their library rules keep the classes but not the no-arg constructors,
# which R8 strips if android.r8.strictFullModeForKeepRules is turned on in gradle.properties.
-keep class * extends androidx.room.RoomDatabase { <init>(); }
-keep class * extends androidx.work.InputMerger { <init>(); }
# React Native Gesture Handler finds the setter by name; R8 already dropped it, which loses the delay
# of a pressed row's highlight in a scrolling list.
-keep interface com.facebook.react.uimanager.HasChildPressedStateDelay { *; }
# Exceptions built in C++ by their signature (expo-modules-core, Exceptions.cpp); only the classes
# are kept by @DoNotStrip.
-keepclassmembers class expo.modules.kotlin.exception.UnexpectedException { <init>(java.lang.String); }
-keepclassmembers class expo.modules.kotlin.exception.InvalidArgsNumberException { <init>(int,int,int); }
-keepclassmembers class expo.modules.kotlin.exception.JavaScriptEvaluateException { <init>(java.lang.String,java.lang.String); }
# The only strong reference to a listener react-native-screens holds through a WeakReference.
-keepclassmembers,allowobfuscation class com.swmansion.rnscreens.gamma.stack.header.StackHeaderCoordinatorLayout { *** onHeaderConfigAttached; }
# Read by name in maplibre-react-native (MLRNMapView).
-keepclassmembers class org.maplibre.android.maps.renderer.surfaceview.MapLibreSurfaceView { *** detachedListener; *** renderThread; }
# @generated end expo-build-properties