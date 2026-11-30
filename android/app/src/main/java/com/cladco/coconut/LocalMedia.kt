package com.cladco.coconut

import android.content.Context
import android.net.Uri
import android.webkit.WebResourceResponse
import java.io.File
import java.io.FileInputStream
import java.io.FilterInputStream
import java.io.InputStream

// 휴대폰의 음악 파일을 화면(WebView)의 <audio> 에 넘겨 준다
// 앞뒤로 건너뛰기(되감기 · 빨리감기 · 진행 막대)가 되도록 Range(부분 요청)를 처리한다

object LocalMedia {

    const val HOST = "appassets.androidplatform.net"


    // 파일 주소(content://...) → 화면에서 쓸 주소
    fun urlOf(uri: String): String {

        return "https://" + HOST + "/media?u=" + Uri.encode(uri)

    }


    fun serve(ctx: Context, u: String?, headers: Map<String, String>): WebResourceResponse {

        if (u.isNullOrEmpty()) {

            return fail(400, "Bad Request")

        }

        val uri = Uri.parse(u)
        val t0 = System.currentTimeMillis()

        try {

            val afd = ctx.contentResolver.openAssetFileDescriptor(uri, "r")

            if (afd == null) {

                return fail(404, "Not Found")

            }

            // 음악 앱 · 파일 앱이 준 파일은 길이를 안 알려 주는 경우가 많다 → 파일 자체에서 읽는다
            var total = afd.length

            if (total < 0) {

                total = afd.parcelFileDescriptor.statSize

            }
            val raw = afd.createInputStream()          // 파일 안의 시작 위치 · 길이는 알아서 맞춰 준다
            val mime = ctx.contentResolver.getType(uri) ?: guessMime(u)

            val range = headers.entries.firstOrNull { it.key.equals("Range", true) }?.value
            val out = HashMap<String, String>()

            out["Accept-Ranges"] = "bytes"
            out["Access-Control-Allow-Origin"] = "*"
            out["Cache-Control"] = "no-cache"

            if (range == null || total < 0) {

                if (total >= 0) {

                    out["Content-Length"] = total.toString()

                }

                return WebResourceResponse(mime, null, 200, "OK", out, Closing(raw, afd, total))

            }

            // "bytes=시작-끝" (끝은 없을 수 있음)
            val spec = range.substringAfter("=").substringBefore(",").trim()
            var start = spec.substringBefore("-").toLongOrNull() ?: 0L
            var end = spec.substringAfter("-").toLongOrNull() ?: (total - 1)

            if (spec.startsWith("-")) {

                // "bytes=-500" = 끝에서 500바이트
                start = maxOf(0L, total - (spec.substring(1).toLongOrNull() ?: 0L))
                end = total - 1

            }

            if (end >= total) {

                end = total - 1

            }

            if (start > end || start >= total) {

                raw.close()
                afd.close()
                out["Content-Range"] = "bytes */" + total

                return WebResourceResponse(mime, null, 416, "Range Not Satisfiable", out, null)

            }

            skipFully(raw, start)

            // 파일 여는 데 오래 걸리면 기록 (다음 곡이 늦게 나올 때 원인 찾기)
            val ms = System.currentTimeMillis() - t0

            if (ms > 300) {

                Log.w("파일 열기 느림 " + ms + "ms 범위 " + start + "-" + end + "/" + total)

            }

            val len = end - start + 1

            out["Content-Range"] = "bytes " + start + "-" + end + "/" + total
            out["Content-Length"] = len.toString()

            return WebResourceResponse(mime, null, 206, "Partial Content", out, Closing(raw, afd, len))

        } catch (e: Exception) {

            Log.w("파일 열기 실패: " + u + " : " + e.message)

            return fail(404, "Not Found")

        }

    }


    // 앨범 사진 (설정 폴더에 복사해 둔 파일)
    fun serveCover(ctx: Context): WebResourceResponse {

        val f = coverFile(ctx)

        if (!f.exists()) {

            return fail(404, "Not Found")

        }

        val out = HashMap<String, String>()

        out["Cache-Control"] = "no-cache"

        return WebResourceResponse("image/jpeg", null, 200, "OK", out, FileInputStream(f))

    }


    fun coverFile(ctx: Context): File {

        return File(ctx.filesDir, "cover.img")

    }


    private fun fail(code: Int, why: String): WebResourceResponse {

        return WebResourceResponse("text/plain", "utf-8", code, why, HashMap(), "".byteInputStream())

    }


    private fun skipFully(s: InputStream, n: Long) {

        var left = n

        while (left > 0) {

            val k = s.skip(left)

            if (k <= 0) {

                break

            }

            left -= k

        }

    }


    fun guessMime(name: String): String {

        val n = name.lowercase()

        return when {

            n.endsWith(".mp3") -> "audio/mpeg"
            n.endsWith(".m4a") || n.endsWith(".aac") -> "audio/mp4"
            n.endsWith(".ogg") || n.endsWith(".opus") -> "audio/ogg"
            n.endsWith(".wav") -> "audio/wav"
            n.endsWith(".flac") -> "audio/flac"
            else -> "audio/mpeg"

        }

    }


    // 정해진 길이만큼만 읽고, 다 읽으면 파일을 닫는다
    private class Closing(s: InputStream, val afd: android.content.res.AssetFileDescriptor, len: Long) : FilterInputStream(s) {

        private var left = len


        // 안드로이드 화면 엔진은 available() 을 "파일 길이"로 쓴다 → 남은 길이를 정확히 알려 준다
        override fun available(): Int {

            return if (left < 0) Int.MAX_VALUE else minOf(left, Int.MAX_VALUE.toLong()).toInt()

        }


        override fun read(): Int {

            if (left == 0L) {

                return -1

            }

            val b = super.read()

            if (b >= 0 && left > 0) {

                left--

            }

            return b

        }


        override fun read(b: ByteArray, off: Int, n: Int): Int {

            if (left == 0L) {

                return -1

            }

            val want = if (left > 0) minOf(n.toLong(), left).toInt() else n
            val k = super.read(b, off, want)

            if (k > 0 && left > 0) {

                left -= k

            }

            return k

        }


        override fun close() {

            try {

                super.close()

            } finally {

                afd.close()

            }

        }

    }

}
