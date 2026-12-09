# N80 (Oliver 9 Dec: Gemini Nano never worked on his Pixel 11 Pro Fold). The release build is shrunk and renamed by R8,
# and genai-common ships no keep rules of its own. Keep ML Kit GenAI and its internal AICore client whole, so renaming
# can never be why AICore's answer can't be read back.
-keep class com.google.mlkit.genai.** { *; }
-keep class com.google.android.gms.internal.mlkit_genai_common.** { *; }
-keep class com.google.android.gms.internal.mlkit_genai_prompt.** { *; }
-keep class com.stayodds.widgetbridge.StayOddsOnDeviceAI { *; }
-dontwarn com.google.mlkit.genai.**

# N82 (found 9 Dec on build 11): R8 removed the empty constructors of ML Kit's start-up registrars, so
# MlKitInitProvider logged "Could not instantiate com.google.mlkit.common.internal.CommonComponentRegistrar
# (NoSuchMethodException <init>)", ML Kit never started, and every Gemini Nano call failed with a NullPointerException
# (text recognition for booking import too). Keep every registrar ML Kit discovers through the manifest, with its
# constructor, plus ML Kit's common runtime.
-keep class * implements com.google.firebase.components.ComponentRegistrar { public <init>(); }
-keep class com.google.mlkit.common.** { *; }
-keep class com.google.mlkit.vision.common.internal.** { *; }
-keep class com.google.mlkit.vision.text.internal.** { *; }
