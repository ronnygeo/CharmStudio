import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

// Real core + story prompt, when core/ has been built: copied into assets at build time.
val syncCoreAssets = tasks.register<Sync>("syncCoreAssets") {
    into(layout.buildDirectory.dir("generated/coreAssets"))
    from(rootProject.file("../core/dist")) { into("core") }
    from(rootProject.file("../core/STORY-PROMPT.md")) { into("prompt") }
}

kotlin { compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) } }

// Release signing: apps/android/keystore.properties (never committed), else CHARM_KEYSTORE* variables (CI).
// Neither set: the release build is unsigned. docs/RELEASING.md makes the key.
val releaseKey = Properties().apply {             // GOT: "java.util." here resolves `java` to Gradle's extension
    rootProject.file("keystore.properties").takeIf { it.isFile }?.inputStream()?.use { load(it) }
}
fun releaseValue(name: String, env: String): String? = releaseKey.getProperty(name) ?: System.getenv(env)?.takeIf { it.isNotEmpty() }

android {
    namespace = "dev.storycharm.charmstudio"
    compileSdk = 36
    defaultConfig {
        applicationId = "dev.storycharm.charmstudio"
        minSdk = 26
        targetSdk = 36
        versionCode = 2
        versionName = "1.0.1"                            // the iPhone app's MARKETING_VERSION too (build-ipa.sh)
        ndk { abiFilters += listOf("arm64-v8a", "x86_64") }
    }
    signingConfigs {
        val store = releaseValue("storeFile", "CHARM_KEYSTORE")
        if (store != null) create("release") {
            storeFile = rootProject.file(store)           // relative to apps/android, or absolute
            storePassword = releaseValue("storePassword", "CHARM_KEYSTORE_PASSWORD")
            keyAlias = releaseValue("keyAlias", "CHARM_KEY_ALIAS")
            keyPassword = releaseValue("keyPassword", "CHARM_KEY_PASSWORD")
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = signingConfigs.findByName("release")
        }
    }
    // WHY: the dependency list Google encrypts into the APK's signing block is unreadable to anyone else, and
    // F-Droid-style catalogues (IzzyOnDroid) reject APKs that carry it.
    dependenciesInfo { includeInApk = false; includeInBundle = false }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    buildFeatures { compose = true; buildConfig = true }
    sourceSets["main"].assets.srcDir(files(layout.buildDirectory.dir("generated/coreAssets")).builtBy(syncCoreAssets))
    packaging { jniLibs { useLegacyPackaging = false } }
    testOptions { unitTests { isReturnDefaultValues = true; isIncludeAndroidResources = true } }
    // Newer androidx releases need compileSdk 37 / AGP 9: pinned on purpose to AGP 8.13.2 + compileSdk 36.
    lint { abortOnError = true; warningsAsErrors = false; disable += listOf("GradleDependency", "NewerVersionAvailable", "ObsoleteSdkInt") }
}

dependencies {
    val compose = platform("androidx.compose:compose-bom:2025.10.01")
    implementation(compose)
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.activity:activity-compose:1.11.0")
    implementation("androidx.core:core-ktx:1.17.0")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.9.4")
    implementation("androidx.webkit:webkit:1.14.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.10.2")
    implementation("org.apache.commons:commons-compress:1.27.1")
    implementation(files("../vendor/sherpa-onnx-1.13.8.aar"))   // not 2.x: it ignores espeak-ng (setup.sh)
    debugImplementation("androidx.compose.ui:ui-tooling")

    testImplementation("junit:junit:4.13.2")
    testImplementation("org.robolectric:robolectric:4.17")
    testImplementation("androidx.compose.ui:ui-test-junit4")
    debugImplementation("androidx.compose.ui:ui-test-manifest")
    testImplementation("org.json:json:20260814")
    testImplementation("org.jetbrains.kotlinx:kotlinx-coroutines-test:1.10.2")
}
tasks.named("preBuild") { dependsOn(syncCoreAssets) }
