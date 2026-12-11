package com.cladco.coconut

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.database.ContentObserver
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewAssetLoader

// 앱 화면: PC 버전의 붐박스 화면(HTML)을 WebView 에 그대로 띄운다
// https://appassets.androidplatform.net/assets/...  → 앱 안의 화면 파일
// https://appassets.androidplatform.net/media?u=... → 휴대폰의 음악 파일 (LocalMedia)
// https://appassets.androidplatform.net/cover       → 앨범 사진

class MainActivity : Activity() {

    companion object {

        // 재생 서비스(알림창 버튼)가 화면에 알릴 때 쓴다
        var current: MainActivity? = null

    }


    lateinit var web: WebView
    lateinit var bridge: Bridge

    // 폰 볼륨 버튼으로 볼륨이 바뀌면 앱 볼륨 노브도 따라 돌게 알려 준다
    private val volWatch = object : ContentObserver(Handler(Looper.getMainLooper())) {

        override fun onChange(selfChange: Boolean) {

            bridge.emit("sysvol", bridge.sysVol())

        }

    }
    private lateinit var assets: WebViewAssetLoader


    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {

        super.onCreate(savedInstanceState)
        current = this

        // 안드로이드 13 부터는 알림(재생 버튼)을 보이려면 허락을 받아야 한다
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {

            requestPermissions(arrayOf("android.permission.POST_NOTIFICATIONS"), 900)

        }

        window.addFlags(WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {

            window.attributes.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES

        }

        assets = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        web = WebView(this)
        web.setBackgroundColor(Color.BLACK)
        setContentView(web)

        val s = web.settings

        s.javaScriptEnabled = true
        s.domStorageEnabled = true
        s.mediaPlaybackRequiresUserGesture = false
        s.textZoom = 100                     // 휴대폰 글자 크기 설정과 상관없이 스킨 크기 그대로
        s.allowFileAccess = false
        s.allowContentAccess = false
        s.setSupportZoom(false)
        s.builtInZoomControls = false
        s.displayZoomControls = false

        bridge = Bridge(this)
        contentResolver.registerContentObserver(Settings.System.CONTENT_URI, true, volWatch)
        web.addJavascriptInterface(bridge, "Android")
        web.webChromeClient = WebChromeClient()

        web.webViewClient = object : WebViewClient() {

            override fun shouldInterceptRequest(view: WebView, req: WebResourceRequest): WebResourceResponse? {

                val url = req.url

                if (url.host != LocalMedia.HOST) {

                    return null

                }

                if (url.path == "/media") {

                    return LocalMedia.serve(this@MainActivity, url.getQueryParameter("u"), req.requestHeaders)

                }

                if (url.path == "/radio") {

                    return RadioStream.serve(url.getQueryParameter("id"))

                }

                // 예비 재생 (휴대폰 화면이 AAC 를 못 풀 때 앱이 직접 풀어서)
                if (url.path == "/pcm") {

                    return Decoder.serveFile(this@MainActivity, url.getQueryParameter("u"), req.requestHeaders)

                }

                if (url.path == "/pcmradio") {

                    return Decoder.serveRadio(url.getQueryParameter("id"))

                }

                if (url.path == "/stream") {

                    return YouTube.serve(url.getQueryParameter("u"), req.requestHeaders)

                }

                if (url.path == "/cover") {

                    return LocalMedia.serveCover(this@MainActivity)

                }

                return assets.shouldInterceptRequest(url)

            }


            // 화면 안의 링크(도움말 등)는 휴대폰 브라우저로 연다
            override fun shouldOverrideUrlLoading(view: WebView, req: WebResourceRequest): Boolean {

                if (req.url.host == LocalMedia.HOST) {

                    return false

                }

                bridge.openExternal(req.url.toString())

                return true

            }

        }

        web.loadUrl("https://" + LocalMedia.HOST + "/assets/android.html")

    }


    override fun onResume() {

        super.onResume()
        hideBars()
        bridge.emit("app:resume", null)

        // 설치 · 하루 사용 집계 (처음 한 번, 날마다 한 번)
        Stats.send(this)

    }


    override fun onWindowFocusChanged(hasFocus: Boolean) {

        super.onWindowFocusChanged(hasFocus)

        if (hasFocus) {

            hideBars()

        }

    }


    // 상태바 · 내비게이션 바를 숨겨 붐박스가 화면 전체를 쓰게 한다 (화면 끝을 밀면 잠깐 나타남)
    @Suppress("DEPRECATION")
    private fun hideBars() {

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {

            window.setDecorFitsSystemWindows(false)

            val c = window.insetsController

            if (c != null) {

                c.hide(WindowInsets.Type.systemBars())
                c.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE

            }

        } else {

            window.decorView.systemUiVisibility = (View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                or View.SYSTEM_UI_FLAG_FULLSCREEN
                or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN)

        }

    }


    // 뒤로 버튼: 음악 앱처럼 화면만 내리고 소리는 계속 (끄려면 전원 버튼)
    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {

        // 화면 안의 메뉴가 열려 있으면 메뉴만 닫는다
        web.evaluateJavascript("window.__androidBack ? window.__androidBack() : false") { r ->

            if (r != "true") {

                moveTaskToBack(true)

            }

        }

    }


    // 파일 · 폴더 · 사진 고르기 창의 결과
    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {

        super.onActivityResult(requestCode, resultCode, data)
        bridge.onPicked(requestCode, resultCode, data)

    }


    // 마이크 권한을 물은 결과
    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {

        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        bridge.onPermission(requestCode, grantResults.isNotEmpty() && grantResults[0] == PackageManager.PERMISSION_GRANTED)

    }


    override fun onDestroy() {

        try {

            contentResolver.unregisterContentObserver(volWatch)

        } catch (e: Exception) {

            // 이미 풀렸음

        }

        MicRecorder.close()
        PlayService.stopNow()
        RadioStream.stop()

        if (current === this) {

            current = null

        }

        web.destroy()
        super.onDestroy()

    }

}
