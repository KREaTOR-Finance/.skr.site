plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Release signing comes from environment variables so no key material ever lives in the repo.
// The Helius API key is deliberately NOT read at build time: the APK is published publicly, and anything
// baked into it can be extracted. Users paste their own free key in Settings at runtime instead.
fun env(name: String): String? = System.getenv(name)?.takeIf { it.isNotBlank() }

android {
    namespace = "site.skr.seekerscan"
    compileSdk = 35

    defaultConfig {
        applicationId = "site.skr.seekerscan"
        minSdk = 26
        targetSdk = 35
        versionCode = 2
        versionName = "0.2.0"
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
    implementation("androidx.webkit:webkit:1.12.1")
}
