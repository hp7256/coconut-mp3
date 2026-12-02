package com.cladco.coconut

import android.webkit.WebResourceResponse
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit

// 라디오 (PC 의 main.js resolveRadio + ffmpeg 역할)
//
// 1. 방송국 주소 받기: kbs:N, mbc:채널, sbs:경로, url:주소 → HLS 재생목록(m3u8) 주소
// 2. HLS 조각(.ts / .aac)을 차례로 받아 AAC 소리만 뽑아 한 줄로 이어 붙인다
// 3. 화면의 재생기는 https://appassets.androidplatform.net/radio?id=... 를 끝없는 AAC 파일처럼 듣는다
//    (같은 주소 안이라 이퀄라이저 · VU · 스펙트럼도 그대로 동작)

object RadioStream {

    private const val UA = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36"

    @Volatile
    private var gen = 0


    // -----------------------------------------------------------
    // 인터넷에서 글 받기
    // -----------------------------------------------------------

    private fun open(url: String, referer: String?): HttpURLConnection {

        val c = URL(url).openConnection() as HttpURLConnection

        c.connectTimeout = 8000
        c.readTimeout = 15000
        c.instanceFollowRedirects = true
        c.setRequestProperty("User-Agent", UA)

        if (referer != null) {

            c.setRequestProperty("Referer", referer)

        }

        return c

    }


    private fun fetchBytes(url: String, referer: String? = null): ByteArray {

        val c = open(url, referer)

        try {

            if (c.responseCode !in 200..299) {

                throw Exception("HTTP " + c.responseCode)

            }

            return c.inputStream.use { it.readBytes() }

        } finally {

            c.disconnect()

        }

    }


    private fun fetchText(url: String, referer: String? = null): String {

        return String(fetchBytes(url, referer), Charsets.UTF_8).trim()

    }


    // -----------------------------------------------------------
    // 1. 방송국 주소 받기 (PC main.js 의 resolveRadio 와 같음)
    // -----------------------------------------------------------

    fun resolve(id: String): String {

        val i = id.indexOf(':')
        val kind = id.substring(0, i)
        val key = id.substring(i + 1)

        return when (kind) {

            "kbs" -> {

                val json = JSONObject(fetchText("https://cfpwwwapi.kbs.co.kr/api/v1/landing/live/channel_code/" + key, "https://onair.kbs.co.kr/"))
                val items = json.optJSONArray("channel_item")
                var url = ""

                if (items != null) {

                    for (n in 0 until items.length()) {

                        val it = items.getJSONObject(n)

                        if (url.isEmpty() || it.optString("media_type") == "radio") {

                            url = it.optString("service_url")

                        }

                        if (it.optString("media_type") == "radio") {

                            break

                        }

                    }

                }

                if (url.isEmpty()) {

                    throw Exception("KBS 주소 없음")

                }

                url

            }

            "mbc" -> fetchText("https://sminiplay.imbc.com/aacplay.ashx?agent=webapp&channel=" + key, "https://mini.imbc.com/")

            "sbs" -> fetchText("https://apis.sbs.co.kr/play-api/1.0/livestream/" + key + "?protocol=hls&ssl=Y", "https://www.sbs.co.kr/")

            else -> key

        }

    }


    // 채널 찾기: 주소를 받아 첫 응답이 오는지 확인
    fun check(id: String): Boolean {

        return try {

            val src = resolve(id)
            val c = open(src, null)

            c.connectTimeout = 6000
            c.readTimeout = 6000

            val ok = c.responseCode in 200..299

            c.disconnect()
            ok

        } catch (e: Exception) {

            Log.w("채널 확인 실패 " + id + " : " + e.message)
            false

        }

    }


    fun stop() {

        gen++

    }


    // -----------------------------------------------------------
    // 2 · 3. 화면 재생기에 끝없는 AAC 소리로 넘겨 주기
    // -----------------------------------------------------------

    fun serve(id: String?): WebResourceResponse {

        stop()

        val my = gen
        val out = QueueStream(my)

        Thread {

            try {

                pump(id ?: "", my, out)

            } catch (e: Exception) {

                if (my == gen) {

                    Log.w("라디오 재생 오류 " + id + " : " + e.message)

                }

            } finally {

                out.finish()

            }

        }.start()

        val headers = HashMap<String, String>()

        headers["Cache-Control"] = "no-store"
        headers["Access-Control-Allow-Origin"] = "*"

        return WebResourceResponse("audio/aac", null, 200, "OK", headers, out)

    }


    private fun pump(id: String, my: Int, out: QueueStream) {

        var playlist = resolve(id)

        Log.w("라디오 주소 " + id + " → " + playlist.take(120))
        var lastSeq = -1L
        var fails = 0
        var firstLog = true

        while (my == gen) {

            var text: String

            try {

                text = fetchText(playlist)
                fails = 0

            } catch (e: Exception) {

                fails++

                if (fails > 5) {

                    throw e

                }

                Thread.sleep(1500)
                continue

            }

            // 여러 음질이 있는 목록이면 첫 번째(또는 소리 전용) 목록으로 들어간다
            if (text.contains("#EXT-X-STREAM-INF")) {

                playlist = absolute(playlist, firstUri(text, "#EXT-X-STREAM-INF"))
                continue

            }

            if (text.contains("#EXT-X-KEY") && !text.contains("METHOD=NONE")) {

                throw Exception("암호화된 방송은 재생할 수 없습니다")

            }

            val seq0 = Regex("#EXT-X-MEDIA-SEQUENCE:(\\d+)").find(text)?.groupValues?.get(1)?.toLongOrNull() ?: 0L
            val target = Regex("#EXT-X-TARGETDURATION:(\\d+)").find(text)?.groupValues?.get(1)?.toLongOrNull() ?: 6L
            val segs = segments(text)

            // 처음에는 끝에서 3 조각 전부터 (너무 늦지도, 끊기지도 않게)
            if (lastSeq < 0) {

                lastSeq = seq0 + maxOf(0, segs.size - 3) - 1

            }

            var wrote = false

            for ((n, uri) in segs.withIndex()) {

                val seq = seq0 + n

                if (seq <= lastSeq) {

                    continue

                }

                if (my != gen) {

                    return

                }

                val data = try {

                    fetchBytes(absolute(playlist, uri))

                } catch (e: Exception) {

                    Log.w("라디오 조각 받기 실패 : " + e.message)
                    lastSeq = seq
                    continue

                }

                val aac = toAdts(data)

                // 첫 조각의 모양을 남겨 둔다 (문제 찾기용)
                if (firstLog) {

                    firstLog = false
                    Log.w("라디오 첫 조각 " + data.size + " → AAC " + aac.size + " 바이트, 앞부분 " + aac.take(4).joinToString(" ") { "%02X".format(it) } + " (" + uri.substringAfterLast('/').take(40) + ")")

                }

                out.put(aac)
                lastSeq = seq
                wrote = true

            }

            // 방송이 끝난 목록(VOD)이면 그만
            if (text.contains("#EXT-X-ENDLIST")) {

                return

            }

            Thread.sleep(if (wrote) target * 1000 / 2 else 1000)

        }

    }


    private fun firstUri(text: String, after: String): String {

        val lines = text.lines()

        for (n in lines.indices) {

            if (lines[n].startsWith(after)) {

                for (k in n + 1 until lines.size) {

                    val l = lines[k].trim()

                    if (l.isNotEmpty() && !l.startsWith("#")) {

                        return l

                    }

                }

            }

        }

        throw Exception("재생목록 주소 없음")

    }


    private fun segments(text: String): List<String> {

        val list = ArrayList<String>()

        for (line in text.lines()) {

            val l = line.trim()

            if (l.isNotEmpty() && !l.startsWith("#")) {

                list.add(l)

            }

        }

        return list

    }


    private fun absolute(base: String, uri: String): String {

        return URL(URL(base), uri).toString()

    }


    // -----------------------------------------------------------
    // 받는 쪽(화면 재생기)이 읽어 가는 통로
    // 라디오를 끄거나 다른 방송으로 바꾸면(gen 이 바뀌면) 끝을 알린다
    // -----------------------------------------------------------

    private class QueueStream(private val my: Int) : InputStream() {

        private val q = LinkedBlockingQueue<ByteArray>()
        private var cur: ByteArray? = null
        private var pos = 0

        @Volatile
        private var done = false


        fun put(b: ByteArray) {

            if (b.isNotEmpty()) {

                // 아무도 안 읽으면 (화면이 멈춤) 오래된 소리는 버린다
                while (q.size > 40) {

                    q.poll()

                }

                q.offer(b)

            }

        }


        fun finish() {

            done = true

        }


        override fun read(): Int {

            val one = ByteArray(1)

            return if (read(one, 0, 1) < 0) -1 else (one[0].toInt() and 0xFF)

        }


        override fun read(b: ByteArray, off: Int, len: Int): Int {

            while (true) {

                val c = cur

                if (c != null && pos < c.size) {

                    val n = minOf(len, c.size - pos)

                    System.arraycopy(c, pos, b, off, n)
                    pos += n

                    return n

                }

                if (my != gen || (done && q.isEmpty())) {

                    return -1

                }

                cur = q.poll(500, TimeUnit.MILLISECONDS)
                pos = 0

            }

        }


        // 안드로이드 화면 엔진은 available() 을 "파일 길이"로 쓴다
        // 0 을 주면 빈 파일로 알고 바로 포기하므로, 끝없는 소리라고 크게 알려 준다
        override fun available(): Int {

            return Int.MAX_VALUE

        }


        override fun close() {

            // 화면이 이 소리를 그만 들으면 받아 오기도 멈춘다
            if (my == gen) {

                gen++

            }

        }

    }


    // -----------------------------------------------------------
    // 조각 → AAC(ADTS) 소리만
    //   .ts  : MPEG-TS 에서 소리 PES 만 골라 머리를 떼어 낸다
    //   .aac : 앞의 ID3 꼬리표만 떼어 낸다
    // -----------------------------------------------------------

    fun toAdts(d: ByteArray): ByteArray {

        if (d.size >= 188 && d[0] == 0x47.toByte()) {

            return demuxTs(d)

        }

        var p = 0

        // ID3 꼬리표 (여러 개일 수 있음)
        while (p + 10 <= d.size && d[p] == 'I'.code.toByte() && d[p + 1] == 'D'.code.toByte() && d[p + 2] == '3'.code.toByte()) {

            val size = ((d[p + 6].toInt() and 0x7F) shl 21) or ((d[p + 7].toInt() and 0x7F) shl 14) or
                ((d[p + 8].toInt() and 0x7F) shl 7) or (d[p + 9].toInt() and 0x7F)

            p += 10 + size

        }

        return if (p == 0) d else d.copyOfRange(minOf(p, d.size), d.size)

    }


    private fun demuxTs(d: ByteArray): ByteArray {

        val out = ByteArrayOutputStream(d.size)
        var audioPid = -1
        var p = 0

        while (p + 188 <= d.size) {

            if (d[p] != 0x47.toByte()) {

                // 동기 바이트가 어긋나면 다음 0x47 을 찾는다
                p++
                continue

            }

            val start = (d[p + 1].toInt() and 0x40) != 0
            val pid = ((d[p + 1].toInt() and 0x1F) shl 8) or (d[p + 2].toInt() and 0xFF)
            val afc = (d[p + 3].toInt() shr 4) and 0x03
            var q = p + 4

            if (afc == 2 || afc == 0) {

                p += 188
                continue

            }

            if (afc == 3) {

                q += 1 + (d[q].toInt() and 0xFF)

            }

            val end = p + 188

            if (q < end && pid != 0 && pid != 0x1FFF) {

                if (start && q + 9 <= end && d[q] == 0.toByte() && d[q + 1] == 0.toByte() && d[q + 2] == 1.toByte()) {

                    val streamId = d[q + 3].toInt() and 0xFF

                    // 소리 PES (0xC0 ~ 0xDF) 를 처음 만난 PID 를 소리로 쓴다
                    if (audioPid < 0 && streamId in 0xC0..0xDF) {

                        audioPid = pid

                    }

                    if (pid == audioPid) {

                        val hdr = 9 + (d[q + 8].toInt() and 0xFF)

                        if (q + hdr < end) {

                            out.write(d, q + hdr, end - (q + hdr))

                        }

                    }

                } else if (pid == audioPid && !start) {

                    out.write(d, q, end - q)

                }

            }

            p += 188

        }

        return out.toByteArray()

    }

}
