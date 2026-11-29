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
        versionCode = 2
        versionName = "0.2.0"

    }

    buildTypes {

        release {

            isMinifyEnabled = false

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

        buildConfig = true

    }

    // PC 화면 폴더 + 안드로이드 전용 화면 파일을 앱 안에 함께 넣는다
    sourceSets["main"].assets.srcDirs("../../renderer", "../web")

}


dependencies {

    implementation("androidx.webkit:webkit:1.12.1")
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.media:media:1.7.0")

}
