package com.cladco.coconut

import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

// 문제 기록: 안드로이드 로그 + 앱 폴더의 log.txt (PC 버전과 같은 방식)

object Log {

    var file: File? = null


    fun w(text: String) {

        android.util.Log.w("cocoNut", text)

        val f = file ?: return

        try {

            if (f.length() > 512 * 1024) {

                f.delete()

            }

            val time = SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.KOREA).format(Date())

            f.appendText(time + "  " + text + "\n")

        } catch (e: Exception) {

            // 기록 실패는 무시

        }

    }

}
