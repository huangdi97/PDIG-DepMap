// PDIG Android 原生 App —— Jetpack Compose / Material 3 / Navigation Compose。
//
// 依赖策略（spec §238）：优先平台 SDK，避免大型第三方框架。
//  - 无网络请求库（产品无业务网络）
//  - 无 analytics / crash SDK
//  - SQLCipher 用于本地库加密（持久化安全要求）

plugins {
    id("com.android.application")
    kotlin("android")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "com.pdig.app"
    compileSdk = 36

    val productionUiGeneration =
        ((project.findProperty("pdigProductionUiGeneration") as String?) ?: "legacy")
            .trim()
            .lowercase()
    require(productionUiGeneration in setOf("legacy", "vnext")) {
        "pdigProductionUiGeneration must be exactly legacy or vnext"
    }
    val productionVNextCutoverApproved =
        ((project.findProperty("pdigProductionVNextCutoverApproved") as String?) ?: "false")
            .toBooleanStrictOrNull()
            ?: error("pdigProductionVNextCutoverApproved must be exactly true or false")

    val inventoryLab = project.findProperty("pdigInventoryLab") == "true"
    defaultConfig {
        applicationId = "com.pdig.app"
        minSdk = 26
        targetSdk = 36
        versionCode = 2
        versionName = "0.3.1"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        // 证据/取证：注入构建时的 git SHA（BuildConfig.GIT_SHA；供截图 manifest 的 commit 字段）。
        buildConfigField("String", "GIT_SHA", "\"${providers.exec { commandLine("git", "rev-parse", "--short", "HEAD") }.standardOutput.asText.get().trim()}\"")
        // R36 production UI generation is BUILD-TIME authority. Intent/runtime
        // preferences cannot change it. Default remains legacy until release cutover.
        buildConfigField("String", "PRODUCTION_UI_GENERATION", "\"$productionUiGeneration\"")
        buildConfigField("boolean", "PRODUCTION_VNEXT_CUTOVER_APPROVED", productionVNextCutoverApproved.toString())
    }
 
     // ---------- Product flavors（docs/platform/ANDROID_VERSIONING_POLICY.md §1.2）----------
     // production = 默认（v0.3.1 corrective：versionCode=2 / 0.3.1；Play 正式上传码待用户 R-3 定案，未冒充上架版）；
     // preview    = GitHub Developer Preview 0.3.1：internal-testing 轨 versionCode 2xxxxx，
     //              applicationId com.pdig.app.preview，明确标识为 Preview，禁止误当生产。
     flavorDimensions += "tier"
     productFlavors {
         create("production") {
             dimension = "tier"
             if (inventoryLab) {
                 applicationIdSuffix = ".inventory"
                 versionNameSuffix = "-inventory-lab"
             }
         }
         create("preview") {
             dimension = "tier"
             val previewSourceSuffix = (project.findProperty("pdigPreviewBuildSha") as String?)?.trim()
             require(previewSourceSuffix == null || Regex("[a-f0-9]{7}").matches(previewSourceSuffix)) {
                 "pdigPreviewBuildSha must be the exact seven-character lowercase hex source HEAD"
             }
             // Hosted CI debug keys are ephemeral: install each exact-source preview beside older
             // ones instead of silently attempting an incompatible in-place signature update.
             applicationIdSuffix = if (previewSourceSuffix == null) ".preview" else ".preview.p$previewSourceSuffix"
             resValue("string", "preview_build_label",
                 if (previewSourceSuffix == null) "PDIG Preview" else "PDIG Preview $previewSourceSuffix")
            versionCode = 200005
            versionName = "0.3.1"
         }
     }

    if (inventoryLab) {
        require(productionUiGeneration == "vnext" && productionVNextCutoverApproved)
        sourceSets.getByName("production").apply {
            manifest.srcFile("src/inventory/AndroidManifest.xml")
            assets.srcDir("src/inventory/assets")
            java.srcDir("src/inventory/kotlin")
        }
        sourceSets.getByName("androidTestProduction").java.srcDir("src/inventory/androidTest")
    } else {
        sourceSets.getByName("production").java.srcDir("src/noInventory/kotlin")
    }
    sourceSets.getByName("preview").java.srcDir("src/noInventory/kotlin")

    // ⚠️ 非生产测试签名（NON_PRODUCTION_TEST_SIGNING）
    // 用途只有一个：验证 release 签名流水线本身可用。
    // 它**不是** production signing；生产签名必须使用用户提供的真实 keystore。
    // 仓库不保存任何口令字面量：三个值一律从环境变量或 -P 读取。
    //   PDIG_NONPROD_KEYSTORE_PASSWORD / PDIG_NONPROD_KEY_ALIAS / PDIG_NONPROD_KEY_PASSWORD
    // 未启用 -PpdigNonProdSigning=true 时返回空串（该 signingConfig 不会被套用）；
    // 已启用但凭据缺失 → 明确失败，绝不 fallback 到硬编码默认值。
    val nonProdSigningEnabled =
        (project.findProperty("pdigNonProdSigning") as String?)?.toBoolean() ?: false

    val nonProdSecret: (String) -> String = { envName ->
        val value = System.getenv(envName) ?: (project.findProperty(envName) as String?) ?: ""
        if (value.isEmpty() && nonProdSigningEnabled) {
            error(
                "NON_PRODUCTION_TEST_SIGNING 已启用（-PpdigNonProdSigning=true），但缺少 $envName。" +
                    "请通过环境变量或 -P$envName=... 提供；仓库不保存任何口令字面量。"
            )
        }
        value
    }
    signingConfigs {
        create("nonProductionTest") {
            storeFile = rootProject.file("../local_private/build-chain/pdig-nonprod.jks")
            storePassword = nonProdSecret("PDIG_NONPROD_KEYSTORE_PASSWORD")
            keyAlias = nonProdSecret("PDIG_NONPROD_KEY_ALIAS")
            keyPassword = nonProdSecret("PDIG_NONPROD_KEY_PASSWORD")
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro",
            )
            // 默认 release **保持未签名**。
            // 只有显式传入 -PpdigNonProdSigning=true 且本地测试 keystore 存在时才套用，
            // 防止把测试密钥或 debug 密钥冒充生产签名。
            val nonProdKs = rootProject.file("../local_private/build-chain/pdig-nonprod.jks")
            if (project.hasProperty("pdigNonProdSigning") && nonProdKs.exists()) {
                signingConfig = signingConfigs.getByName("nonProductionTest")
            }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
}

dependencies {
    implementation(project(":core"))
     implementation(project(":repos"))

    val composeBom = platform("androidx.compose:compose-bom:2024.09.02")
    implementation(composeBom)
    implementation("androidx.activity:activity-compose:1.9.1")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-core")
    implementation("androidx.navigation:navigation-compose:2.8.1")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.5")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.8.5")
    implementation("androidx.biometric:biometric:1.1.0")
    // ⚠ 显式钉住 androidx.fragment 的版本，**不能不写**。
    //
    // `androidx.biometric:biometric:1.1.0` 传递依赖的是 `androidx.fragment:fragment:1.2.5`（2020 年），
    // 而本模块的 `androidx.activity` 是 1.9.1（2024 年）。两代混用会在真机上直接崩溃：
    //
    //   java.lang.IllegalArgumentException: Can only use lower 16 bits for requestCode
    //     at androidx.fragment.app.FragmentActivity.checkForValidRequestCode(FragmentActivity.java:714)
    //     at androidx.fragment.app.FragmentActivity.startActivityForResult(FragmentActivity.java:672)
    //     at ... ImportScreen 的 picker.launch("*/*")
    //
    // 机制：`ActivityResultRegistry` 自动生成的 requestCode 由 activity 1.9.x 决定，
    // 而 `FragmentActivity`（1.2.5）对 requestCode 强制 16 位上限。
    // 因为 `MainActivity` 必须是 FragmentActivity（BiometricPrompt 的硬要求），
    // 这条路径才会被走到 —— 即"App Lock 接线"与"文件选择器"通过宿主基类耦合在一起。
    // 升级到与 activity 同代的 fragment 即可消除。
    implementation("androidx.fragment:fragment:1.7.1")
    implementation("androidx.security:security-crypto:1.1.0-alpha06")
    implementation("androidx.sqlite:sqlite-framework:2.4.0")
    implementation("net.zetetic:sqlcipher-android:4.5.5")
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.8.1")

    debugImplementation("androidx.compose.ui:ui-tooling")

    // ---- 纯 JVM 单测（不依赖设备） ----
    //
    // 在 D-16 之前 `app` 模块的 JVM 单测是 NO-SOURCE：所有判定都只能靠设备。
    // 工作流状态机本身是纯逻辑（不依赖 Android），把它放到 `:app:testDebugUnitTest`
    // 可以**不插设备**就验证"跨锁存活"这条链上唯一可纯逻辑判定的部分。
    testImplementation("junit:junit:4.13.2")
    // 仅测试：真 HTTPS 的 mock 服务器与运行时证书（纯 JVM 库，不进入生产依赖）。
    testImplementation("com.squareup.okhttp3:mockwebserver:4.12.0")
    testImplementation("com.squareup.okhttp3:okhttp-tls:4.12.0")

    // ---- 运行时证据测试（androidTest，仅测试源集，不进入生产代码） ----
    androidTestImplementation("androidx.test:runner:1.6.2")
    androidTestImplementation("androidx.test:rules:1.6.1")
    androidTestImplementation("androidx.test.ext:junit:1.2.1")
    // Compose UI 测试：P0-A（锁不可绕过）/ P1-A（按钮 hitbox）要求
    // "Compose UI test + Emulator 实际 tap" 交叉验证，两个通道都要有。
    androidTestImplementation(composeBom)
    androidTestImplementation("androidx.compose.ui:ui-test-junit4")
    // createAndroidComposeRule 需要一个可调试的空 Activity 载体
    debugImplementation("androidx.compose.ui:ui-test-manifest")
}
 
 // ---------------------------------------------------------------------------
 // 兼容别名：引入 flavor 后旧的单变体任务名不再成立（C4：默认构建不被破坏）。
 // 保留产品以前的命令/脚本可用的任务名，指向 production 变体（默认轨）。
 // ---------------------------------------------------------------------------
 afterEvaluate {
     tasks.register("testDebugUnitTest") {
         dependsOn("testProductionDebugUnitTest")
     }
     tasks.register("connectedDebugAndroidTest") {
         dependsOn("connectedProductionDebugAndroidTest")
     }
     tasks.register("compileDebugKotlin") {
         dependsOn("compileProductionDebugKotlin")
     }
 }
