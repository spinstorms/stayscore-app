# N80 (Oliver 9 Dec: Gemini Nano never worked on his Pixel 11 Pro Fold). The release build is shrunk and renamed by R8,
# and genai-common ships no keep rules of its own. Keep ML Kit GenAI and its internal AICore client whole, so renaming
# can never be why AICore's answer can't be read back.
-keep class com.google.mlkit.genai.** { *; }
-keep class com.google.android.gms.internal.mlkit_genai_common.** { *; }
-keep class com.google.android.gms.internal.mlkit_genai_prompt.** { *; }
-keep class com.stayodds.widgetbridge.StayOddsOnDeviceAI { *; }
-dontwarn com.google.mlkit.genai.**
