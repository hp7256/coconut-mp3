// cocoNut MP3 안드로이드 앱

pluginManagement {

    repositories {

        google()
        mavenCentral()
        gradlePluginPortal()

    }

}


dependencyResolutionManagement {

    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)

    repositories {

        google()
        mavenCentral()

    }

}


rootProject.name = "cocoNut-MP3"
include(":app")
