plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Release signing comes from environment variables so no key material ever lives in the repo.
// The app is a thin shell around https://www.skr.site. It contains no API keys: the Helius key lives
// only on the skr.site server (Vercel env var HELIUS_API_KEY) and never ships in the APK.
fun env(name: String): String? = System.getenv(name)?.takeIf { it.isNotBlank() }

android {
    namespace = "site.skr.seekerscan"
    compileSdk = 35

    defaultConfig {
        applicationId = "site.skr.seekerscan"
        minSdk = 26
        targetSdk = 35
        versionCode = 100
        versionName = "1.0.0"
    }

    val storeFilePath = env("SEEKERSCAN_STORE_FILE")
    signingConfigs {
        if (storeFilePath != null) {
            create("release") {
                storeFile = file(storeFilePath)
                storePassword = env("SEEKERSCAN_STORE_PASSWORD")
                keyAlias = env("SEEKERSCAN_KEY_ALIAS") ?: "seekerscan"
                keyPassword = env("SEEKERSCAN_KEY_PASSWORD") ?: env("SEEKERSCAN_STORE_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            if (storeFilePath != null) signingConfig = signingConfigs.getByName("release")
        }
    }

    buildFeatures {
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    dependenciesInfo {
        includeInApk = false
        includeInBundle = false
    }
}

kotlin {
    compilerOptions {
        jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17)
    }
}

dependencies {
}
