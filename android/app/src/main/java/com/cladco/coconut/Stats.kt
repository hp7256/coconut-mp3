package com.cladco.coconut

import android.content.Context
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

// 사용 집계 (PC 버전과 같은 방식)
//   처음 한 번 stats 릴리스의 android-install.txt 를, 날마다 한 번 android-daily.txt 를 받는다
//   GitHub 가 받은 횟수를 세어 주므로 그 숫자가 설치 수 · 하루 켠 폰 수가 된다
//   기기 번호나 개인 정보는 보내지 않는다

object Stats {

    private const val BASE = "https://github.com/hp7256/coconut-mp3/releases/download/stats/"
    private const val PREF = "stats"

    @Volatile private var busy = false


    // 한국 날짜 (예: 2026-12-12)
    private fun today(): String {

        val f = SimpleDateFormat("yyyy-MM-dd", Locale.KOREA)

        f.timeZone = TimeZone.getTimeZone("Asia/Seoul")

        return f.format(Date())

    }


    private fun hit(name: String): Boolean {

        return try {

            val c = URL(BASE + name).openConnection() as HttpURLConnection

            c.connectTimeout = 10000
            c.readTimeout = 10000
            c.instanceFollowRedirects = true
            c.setRequestProperty("User-Agent", "cocoNut-MP3-Android")

            val ok = c.responseCode in 200..299

            if (ok) {

                c.inputStream.use { it.readBytes() }

            }

            c.disconnect()
            ok

        } catch (e: Exception) {

            Log.w("집계 보내기 실패 " + name + " : " + e.message)
            false

        }

    }


    // 앱을 켜거나 다시 화면에 올 때 부른다. 보낼 것이 없으면 아무것도 안 한다
    fun send(ctx: Context) {

        val p = ctx.applicationContext.getSharedPreferences(PREF, Context.MODE_PRIVATE)

        if (p.getBoolean("off", false) || busy) {

            return

        }

        val day = today()
        val needInstall = !p.getBoolean("installed", false)
        val needDay = p.getString("day", "") != day

        if (!needInstall && !needDay) {

            return

        }

        busy = true

        Thread {

            try {

                if (needInstall && hit("android-install.txt")) {

                    p.edit().putBoolean("installed", true).apply()

                }

                if (needDay && hit("android-daily.txt")) {

                    p.edit().putString("day", day).apply()

                }

            } finally {

                busy = false

            }

        }.start()

    }

}
