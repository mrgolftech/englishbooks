plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val appUrlProp = (project.findProperty("appUrl") as String?)?.trim()
    ?.takeIf { it.isNotEmpty() }
    ?: System.getenv("LITTLEREAD_APP_URL")?.trim()?.takeIf { it.isNotEmpty() }
    ?: "https://example.com"

val appVersionNameProp = (project.findProperty("appVersionName") as String?)?.trim()
    ?.takeIf { it.isNotEmpty() }
    ?: "0.6.3"

val appVersionCodeProp = (project.findProperty("appVersionCode") as String?)?.toIntOrNull()
    ?: 603

android {
    namespace = "xyz.littleread.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "xyz.littleread.app"
        minSdk = 24
        targetSdk = 35
        versionCode = appVersionCodeProp
        versionName = appVersionNameProp
        buildConfigField("String", "APP_URL", "\"${appUrlProp.replace("\"", "")}\"")
    }

    signingConfigs {
        val ksPath = System.getenv("ANDROID_KEYSTORE_PATH")
        if (!ksPath.isNullOrBlank() && file(ksPath).exists()) {
            create("release") {
                storeFile = file(ksPath)
                storePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD") ?: ""
                keyAlias = System.getenv("ANDROID_KEY_ALIAS") ?: "littleread"
                keyPassword = System.getenv("ANDROID_KEY_PASSWORD") ?: storePassword
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            val releaseSign = signingConfigs.findByName("release")
            signingConfig = releaseSign ?: signingConfigs.getByName("debug")
        }
        debug {
            isMinifyEnabled = false
        }
    }

    buildFeatures {
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.core:core-splashscreen:1.0.1")
    implementation("androidx.webkit:webkit:1.12.1")
}
