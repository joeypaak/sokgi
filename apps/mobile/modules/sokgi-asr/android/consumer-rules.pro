# UniFFI bindings for the Rust transcription engine.
-keep class uniffi.sokgi_mobile.** { *; }

# JNA loads its classes and callbacks by reflection. Its desktop-only AWT
# helpers reference java.awt, which Android doesn't have.
-keep class com.sun.jna.** { *; }
-keep class * implements com.sun.jna.** { *; }
-dontwarn java.awt.**
