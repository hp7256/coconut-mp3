// 앱 설정
// 화면(HTML · JS · 스킨)은 PC 버전의 renderer 폴더를 그대로 가져다 쓰고,
// 안드로이드 전용 파일(android.html, android-api.js, android.css)은 android/web 에 둔다.

plugins {

    id("com.android.application")
    id("org.jetbrains.kotlin.android")

}


android {

    namespace = "com.cladco.coconut"
    compileSdk = 35

    defaultConfig {

        applicationId = "com.cladco.coconut"
        minSdk = 24
        targetSdk = 35
        // 버전 이름: 년.월.일-그날의 빌드 차수 (예: 26.12.03-1). versionCode 는 올릴 때마다 1 씩 늘린다
        versionCode = 40
        versionName = "26.12.03-1"

    }

    // 서명 열쇠 고정: 빌드할 때마다 새 열쇠가 생기면 폰에서 "패키지 충돌"로 업데이트 설치가 안 된다
    // 열쇠 파일(coconut.keystore)은 저장소에 올리지 않고, GitHub 비밀값(ANDROID_KEYSTORE_B64)에서 꺼내 쓴다
    val fixedKey = file("coconut.keystore")

    signingConfigs {

        getByName("debug") {

            if (fixedKey.exists()) {

                storeFile = fixedKey
                storePassword = System.getenv("ANDROID_KEY_PASS") ?: "coconut"
                keyAlias = "coconut"
                keyPassword = System.getenv("ANDROID_KEY_PASS") ?: "coconut"

            }

        }

    }

    buildTypes {

        debug {

            signingConfig = signingConfigs.getByName("debug")

        }

        // 정식(release) 빌드: 시험용과 같은 고정 열쇠로 서명해서, 깔려 있던 앱 위에 그대로 덮어 설치된다
        // 코드 줄이기(minify)는 끈다 (유튜브 주소를 읽는 NewPipe 가 이름으로 클래스를 찾는다)
        release {

            isMinifyEnabled = false
            isDebuggable = false
            signingConfig = signingConfigs.getByName("debug")

        }

    }

    compileOptions {

        isCoreLibraryDesugaringEnabled = true
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17

    }

    kotlinOptions {

        jvmTarget = "17"

    }

    // 정식 빌드 때 도는 검사(lint)로 빌드가 멈추지 않게
    lint {

        checkReleaseBuilds = false
        abortOnError = false

    }

    buildFeatures {

        buildConfig = true

    }

    // PC 화면 폴더 + 안드로이드 전용 화면 파일을 앱 안에 함께 넣는다
    sourceSets["main"].assets.srcDirs("../../renderer", "../web")

}


dependencies {

    implementation("androidx.webkit:webkit:1.12.1")
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.media:media:1.7.0")

    // 유튜브 · 사운드클라우드 링크 → 소리 주소 (NewPipe 앱이 쓰는 것)
    implementation("com.github.TeamNewPipe:NewPipeExtractor:v0.27.1")

    // 옛 안드로이드(7 · 7.1)에서도 NewPipe 가 쓰는 자바 기능이 돌게
    coreLibraryDesugaring("com.android.tools:desugar_jdk_libs_nio:2.1.4")

}
