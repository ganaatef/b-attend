import java.io.FileInputStream
import java.util.Properties

// Only a push-enabled build with a Firebase Android config needs the
// Google Services Gradle plugin on its build classpath.
buildscript {
    if (project.file("google-services.json").isFile) {
        repositories { google(); mavenCentral() }
        dependencies { classpath("com.google.gms:google-services:4.4.4") }
    }
}

plugins {
    id("com.android.application")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

// Normal pilot builds do not need a Firebase project or Google config.
if (file("google-services.json").isFile) {
    apply(plugin = "com.google.gms.google-services")
}

// Single source of truth for the Android package / Play Store application id.
// Must equal GOOGLE_PLAY_INTEGRITY_PACKAGE_NAME on the B-Attend server.
val battendApplicationId = "app.battend.staff"

// Release signing: create android/key.properties (never commit it) with
// storePassword, keyPassword, keyAlias and storeFile. See mobile/README.md.
val keystoreProperties = Properties()
val keystorePropertiesFile = rootProject.file("key.properties")
val hasReleaseKeystore = keystorePropertiesFile.exists()
if (hasReleaseKeystore) {
    keystoreProperties.load(FileInputStream(keystorePropertiesFile))
}

android {
    namespace = battendApplicationId
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    defaultConfig {
        applicationId = battendApplicationId
        minSdk = flutter.minSdkVersion
        targetSdk = flutter.targetSdkVersion
        versionCode = flutter.versionCode
        versionName = flutter.versionName
    }

    signingConfigs {
        if (hasReleaseKeystore) {
            create("release") {
                keyAlias = keystoreProperties["keyAlias"] as String
                keyPassword = keystoreProperties["keyPassword"] as String
                storeFile = file(keystoreProperties["storeFile"] as String)
                storePassword = keystoreProperties["storePassword"] as String
            }
        }
    }

    buildTypes {
        release {
            // Falls back to the debug key only so `flutter run --release` works
            // locally. Play uploads must be signed with the upload key.
            signingConfig = if (hasReleaseKeystore) {
                signingConfigs.getByName("release")
            } else {
                signingConfigs.getByName("debug")
            }
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}

dependencies {
    // Play Integrity API (standard requests via StandardIntegrityManager).
    implementation("com.google.android.play:integrity:1.4.0")
}

flutter {
    source = "../.."
}
