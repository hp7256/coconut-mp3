package com.cladco.coconut

import android.content.ContentValues
import android.content.Context
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.webkit.WebResourceResponse
import org.json.JSONArray
import org.json.JSONObject
import org.schabi.newpipe.extractor.MediaFormat
import org.schabi.newpipe.extractor.NewPipe
import org.schabi.newpipe.extractor.Page
import org.schabi.newpipe.extractor.downloader.Downloader
import org.schabi.newpipe.extractor.downloader.Request
import org.schabi.newpipe.extractor.downloader.Response
import org.schabi.newpipe.extractor.exceptions.ReCaptchaException
import org.schabi.newpipe.extractor.localization.ContentCountry
import org.schabi.newpipe.extractor.localization.Localization
import org.schabi.newpipe.extractor.playlist.PlaylistInfo
import org.schabi.newpipe.extractor.stream.AudioStream
import org.schabi.newpipe.extractor.stream.DeliveryMethod
import org.schabi.newpipe.extractor.stream.StreamInfo
import org.schabi.newpipe.extractor.stream.StreamInfoItem
import java.io.File
import java.io.FileOutputStream
import java.io.OutputStream
import java.net.HttpURLConnection
import java.net.URL

// 유튜브 · 사운드클라우드 · 밴드캠프 (PC 의 yt-dlp 역할을 NewPipe Extractor 가 한다)
//
// 1. info    : 링크 → 제목 · 길이 · 소리 주소
// 2. serve   : 화면 재생기는 https://appassets.androidplatform.net/stream?u=... 로 듣는다
//              (같은 주소 안이라 이퀄라이저 · VU · 스펙트럼도 그대로, 앞뒤로 건너뛰기도 된다)
// 3. list    : 유튜브 재생목록 · 믹스 → 곡 목록
// 4. extract : 소리를 받아 휴대폰 음악 폴더(Music/cocoNut)에 저장

object YouTube {

    private const val UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:128.0) Gecko/20100101 Firefox/128.0"
    private const val UA_ANDROID = "com.google.android.youtube/19.28.35 (Linux; U; Android 14; KR) gzip"
    private const val UA_IOS = "com.google.ios.youtube/19.45.4 (iPhone16,2; U; CPU iOS 18_1_0 like Mac OS X; KR)"
    private const val CHUNK = 4L * 1024 * 1024          // 한 번에 받는 크기 (유튜브는 크게 받으면 느려진다)
    private const val MAX_LIST = 200

    @Volatile
    private var ready = false


    // -----------------------------------------------------------
    // NewPipe 가 인터넷을 쓸 때 부르는 곳
    // -----------------------------------------------------------

    private class Net : Downloader() {

        override fun execute(request: Request): Response {

            val c = URL(request.url()).openConnection() as HttpURLConnection

            c.connectTimeout = 10000
            c.readTimeout = 20000
            c.instanceFollowRedirects = true
            c.requestMethod = request.httpMethod()
            c.setRequestProperty("User-Agent", UA)

            for ((k, vs) in request.headers()) {

                for ((n, v) in vs.withIndex()) {

                    if (n == 0) {

                        c.setRequestProperty(k, v)

                    } else {

                        c.addRequestProperty(k, v)

                    }

                }

            }

            val body = request.dataToSend()

            if (body != null) {

                c.doOutput = true
                c.outputStream.use { it.write(body) }

            }

            try {

                val code = c.responseCode

                if (code == 429) {

                    throw ReCaptchaException("유튜브가 잠시 막았습니다 (요청이 너무 많음)", request.url())

                }

                val s = if (code >= 400) c.errorStream else c.inputStream
                val text = s?.use { String(it.readBytes(), Charsets.UTF_8) } ?: ""
                val heads = HashMap<String, List<String>>()

                for ((k, v) in c.headerFields) {

                    if (k != null) {

                        heads[k] = v

                    }

                }

                return Response(code, c.responseMessage, heads, text, c.url.toString())

            } finally {

                c.disconnect()

            }

        }

    }


    private fun init() {

        if (!ready) {

            NewPipe.init(Net(), Localization("ko", "KR"), ContentCountry("KR"))
            ready = true

        }

    }


    private fun fail(e: Throwable): JSONObject {

        Log.w("유튜브 실패 : " + e.javaClass.simpleName + " " + e.message)

        val why = when {

            e is ReCaptchaException -> "유튜브가 잠시 막았습니다. 조금 뒤에 다시 해 주세요"
            (e.message ?: "").contains("age", true) -> "나이 제한 영상이라 열 수 없습니다"
            (e.message ?: "").contains("private", true) -> "비공개 영상입니다"
            else -> "링크를 열지 못했습니다 (" + (e.message ?: e.javaClass.simpleName).take(80) + ")"

        }

        return JSONObject().put("ok", false).put("error", why)

    }


    // 소리만 있는 것 중 가장 좋은 음질 (m4a 를 먼저)
    private fun bestAudio(info: StreamInfo, m4aFirst: Boolean): AudioStream? {

        val list = info.audioStreams.filter { it.isUrl && it.deliveryMethod == DeliveryMethod.PROGRESSIVE_HTTP }

        if (list.isEmpty()) {

            return null

        }

        if (m4aFirst) {

            val m4a = list.filter { it.format == MediaFormat.M4A }

            if (m4a.isNotEmpty()) {

                return m4a.maxByOrNull { it.averageBitrate }

            }

        }

        return list.maxByOrNull { it.averageBitrate }

    }


    // -----------------------------------------------------------
    // 1. 링크 → 제목 · 길이 · 소리 주소
    // -----------------------------------------------------------

    fun info(link: String): JSONObject {

        return try {

            init()

            val info = StreamInfo.getInfo(link)
            val a = bestAudio(info, false)

            if (a == null) {

                JSONObject().put("ok", false).put("error", "이 영상에서 소리를 찾지 못했습니다")

            } else {

                JSONObject()
                    .put("ok", true)
                    .put("title", info.name)
                    .put("duration", info.duration)
                    .put("url", "https://" + LocalMedia.HOST + "/stream?u=" + Uri.encode(a.content))

            }

        } catch (e: Throwable) {

            fail(e)

        }

    }


    // -----------------------------------------------------------
    // 2. 소리 주소를 화면 재생기에 넘겨 주기 (부분 요청 처리)
    // -----------------------------------------------------------

    private fun openStream(url: String, start: Long, end: Long): HttpURLConnection {

        val c = URL(url).openConnection() as HttpURLConnection
        val client = Regex("[?&]c=([A-Z_0-9]+)").find(url)?.groupValues?.get(1) ?: ""

        c.connectTimeout = 10000
        c.readTimeout = 20000
        c.instanceFollowRedirects = true

        // 유튜브는 소리 주소를 받은 방식(안드로이드 · 아이폰 · 웹)과 같은 모습으로 받아야 한다
        if (client.startsWith("ANDROID")) {

            c.setRequestProperty("User-Agent", UA_ANDROID)

        } else if (client.startsWith("IOS")) {

            c.setRequestProperty("User-Agent", UA_IOS)

        } else {

            c.setRequestProperty("User-Agent", UA)

            if (url.contains("googlevideo.com")) {

                c.setRequestProperty("Origin", "https://www.youtube.com")
                c.setRequestProperty("Referer", "https://www.youtube.com/")

            }

        }

        c.setRequestProperty("Range", "bytes=" + start + "-" + (if (end >= 0) end.toString() else ""))

        return c

    }


    // 조각(4MB)씩 차례로 받아 한 줄로 이어 주는 통로
    private class Chunks(private val url: String, private var c: HttpURLConnection?, private var pos: Long, private val total: Long) : java.io.InputStream() {

        private var s: java.io.InputStream? = c?.inputStream


        override fun read(): Int {

            val one = ByteArray(1)

            return if (read(one, 0, 1) < 0) -1 else (one[0].toInt() and 0xFF)

        }


        override fun read(b: ByteArray, off: Int, n: Int): Int {

            while (pos < total) {

                val cur = s

                if (cur == null) {

                    // 다음 조각
                    val nc = YouTube.openStream(url, pos, minOf(total - 1, pos + YouTube.CHUNK - 1))

                    if (nc.responseCode !in 200..299) {

                        Log.w("유튜브 다음 조각 실패 HTTP " + nc.responseCode)
                        nc.disconnect()

                        return -1

                    }

                    c = nc
                    s = nc.inputStream

                    continue

                }

                val k = cur.read(b, off, n)

                if (k > 0) {

                    pos += k

                    return k

                }

                // 이 조각 끝
                cur.close()
                c?.disconnect()
                s = null
                c = null

            }

            return -1

        }


        override fun close() {

            try {

                s?.close()

            } catch (e: Exception) {

                // 닫기 실패는 무시

            }

            c?.disconnect()

        }

    }


    fun serve(u: String?, headers: Map<String, String>): WebResourceResponse {

        if (u.isNullOrEmpty()) {

            return WebResourceResponse("text/plain", "utf-8", 400, "Bad Request", null, null)

        }

        try {

            val range = headers.entries.firstOrNull { it.key.equals("Range", true) }?.value
            val spec = range?.substringAfter("=")?.substringBefore(",")?.trim() ?: "0-"
            val start = spec.substringBefore("-").toLongOrNull() ?: 0L

            // 유튜브는 크게 받으면 느려지므로 조각씩 받아 한 줄로 이어 준다 (Chunks)
            val c = openStream(u, start, start + CHUNK - 1)
            val code = c.responseCode

            if (code !in 200..299) {

                Log.w("유튜브 소리 받기 실패 HTTP " + code)
                c.disconnect()

                return WebResourceResponse("text/plain", "utf-8", 502, "Bad Gateway", null, null)

            }

            val out = HashMap<String, String>()
            val mime = (c.contentType ?: "audio/mp4").substringBefore(";")

            out["Accept-Ranges"] = "bytes"
            out["Access-Control-Allow-Origin"] = "*"
            out["Cache-Control"] = "no-cache"

            val total = c.getHeaderField("Content-Range")?.substringAfter("/")?.toLongOrNull() ?: -1L

            if (code == 206 && total > 0) {

                val len = total - start

                out["Content-Range"] = "bytes " + start + "-" + (total - 1) + "/" + total
                out["Content-Length"] = len.toString()

                return WebResourceResponse(mime, null, 206, "Partial Content", out, Ranged(Chunks(u, c, start, total), start, len))

            }

            // 처음부터 통째로 준 경우
            val len = c.contentLengthLong

            if (len >= 0) {

                out["Content-Length"] = len.toString()

            }

            return WebResourceResponse(mime, null, 200, "OK", out, Ranged(c.inputStream, 0, len) { c.disconnect() })

        } catch (e: Exception) {

            Log.w("유튜브 소리 받기 실패 : " + e.message)

            return WebResourceResponse("text/plain", "utf-8", 502, "Bad Gateway", null, null)

        }

    }


    // -----------------------------------------------------------
    // 3. 재생목록 · 믹스 → 곡 목록
    // -----------------------------------------------------------

    private fun idOf(url: String): String {

        val v = Regex("[?&]v=([\\w-]{11})").find(url)?.groupValues?.get(1)

        if (v != null) {

            return v

        }

        return Regex("youtu\\.be/([\\w-]{11})").find(url)?.groupValues?.get(1) ?: url

    }


    fun list(link: String): JSONObject {

        return try {

            init()

            val info = PlaylistInfo.getInfo(link)
            val items = ArrayList<StreamInfoItem>(info.relatedItems)
            var next: Page? = info.nextPage
            val seen = HashSet<String>()
            val arr = JSONArray()

            // 다음 쪽이 있으면 더 받는다 (믹스는 끝이 없으므로 적당히)
            while (Page.isValid(next) && items.size < MAX_LIST) {

                val more = PlaylistInfo.getMoreItems(info.service, link, next)

                if (more.items.isEmpty()) {

                    break

                }

                items.addAll(more.items)
                next = more.nextPage

            }

            for (it in items) {

                val id = idOf(it.url)

                if (arr.length() >= MAX_LIST || !seen.add(id)) {

                    continue

                }

                arr.put(JSONObject()
                    .put("id", id)
                    .put("link", it.url)
                    .put("title", it.name)
                    .put("duration", maxOf(0L, it.duration)))

            }

            if (arr.length() == 0) {

                JSONObject().put("ok", false).put("error", "재생목록이 비어 있습니다")

            } else {

                JSONObject().put("ok", true).put("entries", arr)

            }

        } catch (e: Throwable) {

            fail(e)

        }

    }


    // -----------------------------------------------------------
    // 4. 음원 추출 : 휴대폰 음악 폴더(Music/cocoNut)에 저장
    // -----------------------------------------------------------

    private fun safeName(s: String): String {

        val n = s.replace(Regex("[\\\\/:*?\"<>|\\r\\n\\t]"), " ").replace(Regex("\\s+"), " ").trim()

        return (if (n.isEmpty()) "YouTube" else n).take(120)

    }


    // 소리 주소에서 끝까지 받아 o 에 쓴다 (조금씩 나눠 받기)
    private fun download(url: String, o: OutputStream, progress: (Int) -> Unit) {

        var pos = 0L
        var total = -1L
        var last = -1
        val buf = ByteArray(64 * 1024)

        progress(1)

        do {

            val c = openStream(url, pos, pos + CHUNK - 1)
            val code = c.responseCode

            if (code !in 200..299) {

                c.disconnect()
                throw Exception("HTTP " + code)

            }

            if (total < 0) {

                total = c.getHeaderField("Content-Range")?.substringAfter("/")?.toLongOrNull() ?: c.contentLengthLong

            }

            c.inputStream.use { s ->

                var n = s.read(buf)

                while (n > 0) {

                    o.write(buf, 0, n)
                    pos += n

                    val pct = if (total > 0) (pos * 100 / total).toInt().coerceIn(1, 100) else 50

                    if (pct != last) {

                        last = pct
                        progress(pct)

                    }

                    n = s.read(buf)

                }

            }

            c.disconnect()

            // 처음부터 다 준 경우(200)는 한 번에 끝
            if (code == 200) {

                break

            }

        } while (total > 0 && pos < total)


    }


    // -----------------------------------------------------------
    // 5. 다음 곡 · 이전 곡 미리 받기 (앱 임시 폴더, 하나씩 차례로)
    //    다음 곡을 누르면 받아 둔 파일로 바로 재생 (유튜브 연결 기다림 없음)
    // -----------------------------------------------------------

    private const val KEEP = 8                       // 임시 폴더에 남겨 둘 곡 수
    private val cache = HashMap<String, File>()      // 링크 → 다 받은 파일
    private val queue = ArrayList<String>()
    private var running = false


    @Synchronized
    fun cached(link: String): String? {

        val f = cache[link]

        if (f != null && f.exists()) {

            f.setLastModified(System.currentTimeMillis())

            return LocalMedia.urlOf(Uri.fromFile(f).toString())

        }

        return null

    }


    @Synchronized
    fun prefetch(ctx: Context, links: List<String>) {

        for (l in links) {

            if (l.isNotEmpty() && cached(l) == null && !queue.contains(l)) {

                queue.add(l)

            }

        }

        if (!running && queue.isNotEmpty()) {

            running = true
            Thread { prefetchRun(ctx) }.start()

        }

    }


    private fun prefetchRun(ctx: Context) {

        val dir = File(ctx.cacheDir, "yt")

        dir.mkdirs()

        while (true) {

            val link: String

            synchronized(this) {

                if (queue.isEmpty()) {

                    running = false

                    return

                }

                link = queue.removeAt(0)

            }

            val t0 = System.currentTimeMillis()

            try {

                init()

                val info = StreamInfo.getInfo(link)
                val a = bestAudio(info, false) ?: continue
                val ext = a.format?.suffix ?: "m4a"
                val f = File(dir, idOf(link).replace(Regex("[^\\w-]"), "_") + "." + ext)
                val part = File(dir, f.name + ".part")

                FileOutputStream(part).use { o -> download(a.content, o) {} }

                if (part.renameTo(f)) {

                    synchronized(this) {

                        cache[link] = f

                    }

                    Log.w("유튜브 미리 받기 " + (System.currentTimeMillis() - t0) + "ms " + (f.length() / 1024) + "KB : " + info.name)

                }

            } catch (e: Throwable) {

                Log.w("유튜브 미리 받기 실패 : " + e.message)

            }

            trim(dir)

        }

    }


    // 오래된 임시 파일 지우기
    private fun trim(dir: File) {

        val files = dir.listFiles()?.filter { !it.name.endsWith(".part") }?.sortedByDescending { it.lastModified() } ?: return

        for (f in files.drop(KEEP)) {

            synchronized(this) {

                cache.entries.removeAll { it.value == f }

            }

            f.delete()

        }

    }


    fun extract(ctx: Context, link: String, title: String, progress: (Int) -> Unit): JSONObject {

        var target: Uri? = null

        return try {

            init()

            val info = StreamInfo.getInfo(link)
            val a = bestAudio(info, true) ?: return JSONObject().put("ok", false).put("error", "이 영상에서 소리를 찾지 못했습니다")
            val name = safeName(title.ifEmpty { info.name })
            val ext = if (a.format == MediaFormat.M4A) "m4a" else (a.format?.suffix ?: "m4a")
            val mime = a.format?.mimeType ?: "audio/mp4"
            val out: OutputStream

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {

                val v = ContentValues()

                v.put(MediaStore.Audio.Media.DISPLAY_NAME, "$name.$ext")
                v.put(MediaStore.Audio.Media.MIME_TYPE, mime)
                v.put(MediaStore.Audio.Media.RELATIVE_PATH, Environment.DIRECTORY_MUSIC + "/cocoNut")
                v.put(MediaStore.Audio.Media.IS_PENDING, 1)

                target = ctx.contentResolver.insert(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, v) ?: throw Exception("저장할 곳을 만들지 못했습니다")
                out = ctx.contentResolver.openOutputStream(target!!) ?: throw Exception("저장할 곳을 열지 못했습니다")

            } else {

                val dir = File(ctx.getExternalFilesDir(Environment.DIRECTORY_MUSIC), "cocoNut")

                dir.mkdirs()

                val f = File(dir, "$name.$ext")

                target = Uri.fromFile(f)
                out = FileOutputStream(f)

            }

            out.use { o -> download(a.content, o, progress) }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {

                val v = ContentValues()

                v.put(MediaStore.Audio.Media.IS_PENDING, 0)
                ctx.contentResolver.update(target!!, v, null, null)

            }

            JSONObject()
                .put("ok", true)
                .put("name", name)
                .put("url", LocalMedia.urlOf(target.toString()))
                .put("path", target.toString())
                .put("type", "MP3")
                .put("len", info.duration)

        } catch (e: Throwable) {

            // 받다 만 파일은 지운다
            val t = target

            if (t != null) {

                try {

                    if (t.scheme == "file") {

                        File(t.path ?: "").delete()

                    } else {

                        ctx.contentResolver.delete(t, null, null)

                    }

                } catch (x: Exception) {

                    Log.w("받다 만 파일 지우기 실패 : " + x.message)

                }

            }

            fail(e)

        }

    }

}
