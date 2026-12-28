package com.cladco.coconut

import android.Manifest
import android.app.AlertDialog
import android.content.ContentUris
import android.content.ContentValues
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.DocumentsContract
import android.provider.MediaStore
import android.provider.OpenableColumns
import android.util.Base64
import android.webkit.JavascriptInterface
import android.widget.EditText
import android.widget.Toast
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

// 화면(JS) ↔ 안드로이드 다리
// PC 버전의 main.js 가 하던 일을 여기서 한다.
// 화면 쪽 android-api.js 가 window.api 를 만들어 Android.call(번호, 이름, 인자) 로 부른다.
// 결과는 window.__androidReply(번호, JSON 글자) 로, 알림은 window.__androidEvent(이름, JSON 글자) 로 돌려준다.

class Bridge(private val act: MainActivity) {

    private val settingsFile = File(act.filesDir, "settings.json")
    private var settings = JSONObject()

    // 고르기 창을 띄우고 결과를 기다리는 요청 (창 종류 → 요청 번호)
    private val waiting = HashMap<Int, Int>()
    private var plItems: JSONArray? = null
    private var micWaiting = -1

    private val AUDIO = Regex("\\.(mp3|m4a|aac|ogg|opus|wav|flac)$", RegexOption.IGNORE_CASE)

    companion object {

        const val PICK_FILES = 11
        const val PICK_FOLDER = 12
        const val PICK_COVER = 13
        const val PL_LOAD = 15
        const val PICK_LYRICS = 16
        const val MIC_PERMISSION = 901

    }


    init {

        Log.file = File(act.filesDir, "log.txt")

        try {

            if (settingsFile.exists()) {

                settings = JSONObject(settingsFile.readText())

            }

        } catch (e: Exception) {

            Log.w("설정 읽기 실패: " + e.message)

        }

    }


    // -----------------------------------------------------------
    // 화면에서 바로 값을 받는 것 (기다리지 않음)
    // -----------------------------------------------------------

    @JavascriptInterface
    fun version(): String {

        return BuildConfig.VERSION_NAME

    }


    // 저장해 둔 파일 주소(content://...) → 화면에서 재생할 주소
    @JavascriptInterface
    fun mediaUrl(path: String): String {

        return LocalMedia.urlOf(path)

    }


    // -----------------------------------------------------------
    // 화면에서 부르는 기능 (결과는 나중에 reply 로)
    // -----------------------------------------------------------

    @JavascriptInterface
    fun call(id: Int, name: String, argsText: String) {

        act.runOnUiThread {

            try {

                run(id, name, JSONArray(argsText))

            } catch (e: Exception) {

                Log.w("기능 실패 " + name + ": " + e.message)
                reply(id, null)

            }

        }

    }


    private fun run(id: Int, name: String, args: JSONArray) {

        when (name) {

            "loadSettings" -> reply(id, settings)

            "saveSettings" -> {

                val d = args.optJSONObject(0)

                if (d != null) {

                    for (k in d.keys()) {

                        settings.put(k, d.get(k))

                    }

                    writeSettings()

                }

                reply(id, true)

            }

            "setSkin" -> {

                settings.put("skin", args.optString(0, "skin1"))
                writeSettings()
                reply(id, null)

            }

            "openFiles" -> {

                val i = Intent(Intent.ACTION_OPEN_DOCUMENT)

                i.addCategory(Intent.CATEGORY_OPENABLE)
                i.type = "audio/*"
                i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                ask(PICK_FILES, id, i)

            }

            "openFolder" -> ask(PICK_FOLDER, id, Intent(Intent.ACTION_OPEN_DOCUMENT_TREE))

            "plSave" -> {

                plItems = args.optJSONArray(0)

                // 이름은 화면(금속 창)에서 받아 온다. 없으면 예전처럼 안드로이드 창으로 묻기
                val given = args.optString(1, "").replace(Regex("[\\\\/:*?\"<>|\\r\\n\\t]"), " ").trim().take(80)

                if (given.isNotEmpty()) {

                    reply(id, savePlaylistTo(given))

                } else {

                    askPlName(id)

                }

            }

            "plLoad" -> pickPlaylist(id)

            // 저장된 재생목록 이름들 (화면의 금속 창에서 고른다)
            "plNames" -> {

                val arr = JSONArray()

                for ((n, _) in plList()) {

                    arr.put(n.substringBeforeLast('.'))

                }

                reply(id, arr)

            }

            // 이름으로 불러오기
            "plLoadName" -> {

                val want = args.optString(0, "")
                val hit = plList().firstOrNull { it.first.substringBeforeLast('.') == want }

                if (hit != null) {

                    reply(id, loadPlaylist(hit.second))

                } else {

                    reply(id, JSONObject().put("ok", false).put("error", "재생목록을 찾지 못했습니다: " + want))

                }

            }

            // 다른 곳에서 찾기 (파일 고르기)
            "plPick" -> plPicker(id)

            "coverPick" -> {

                val i = Intent(Intent.ACTION_OPEN_DOCUMENT)

                i.addCategory(Intent.CATEGORY_OPENABLE)
                i.type = "image/*"
                ask(PICK_COVER, id, i)

            }

            "coverReset" -> {

                LocalMedia.coverFile(act).delete()
                reply(id, null)

            }

            "coverGet" -> reply(id, coverUrl())

            "clipRead" -> {

                val cm = act.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                val clip = cm.primaryClip
                val text = if (clip != null && clip.itemCount > 0) clip.getItemAt(0).coerceToText(act).toString() else ""

                reply(id, text)

            }

            "ytBrowse" -> {

                val link = args.optString(0, "")

                openExternal(if (link.startsWith("http")) link else "https://m.youtube.com/")
                reply(id, "outside")

            }

            // 미리 받아 둔 유튜브 소리
            "ytCacheGet" -> reply(id, YouTube.cached(args.optString(0)))

            "ytPrefetch" -> {

                val arr = args.optJSONArray(0)
                val links = ArrayList<String>()

                if (arr != null) {

                    for (n in 0 until arr.length()) {

                        links.add(arr.optString(n))

                    }

                }

                YouTube.prefetch(act.applicationContext, links)
                reply(id, null)

            }

            "radioCheck" -> {

                // 인터넷 확인은 화면을 멈추지 않게 따로
                val src = args.optString(0)

                Thread { reply(id, JSONObject().put("ok", RadioStream.check(src))) }.start()

            }

            "radioStop" -> {

                RadioStream.stop()
                reply(id, null)

            }

            // 화면에서 생긴 문제를 log.txt 에 남긴다
            "log" -> {

                Log.w("화면 : " + args.optString(0))
                reply(id, null)

            }

            "showLog" -> {

                showLog()
                reply(id, null)

            }

            // 재생 상태 → 알림창 · 잠금화면 (곡 이름, 재생/일시정지)
            "nowPlaying" -> {

                PlayService.sync(act, args.optString(0), args.optString(1), args.optBoolean(2), args.optBoolean(3))
                reply(id, null)

            }

            // 유튜브 · 사운드클라우드 (인터넷을 쓰므로 화면을 멈추지 않게 따로)
            "ytInfo" -> {

                val link = args.optString(0)

                Thread { reply(id, YouTube.info(link)) }.start()

            }

            "ytList" -> {

                val link = args.optString(0)

                Thread { reply(id, YouTube.list(link)) }.start()

            }

            "ytExtract" -> {

                val link = args.optString(0)
                val title = args.optString(1)

                Thread { reply(id, YouTube.extract(act, link, title) { pct -> emit("yt:progress", pct) }) }.start()

            }

            // 가사: 읽는 법 · 고르는 순서는 화면(lyrics-android.js)이, 파일과 인터넷은 여기서
            "lyricsLoad" -> reply(id, lyricsFile(args.optString(0)).let { if (it.exists()) it.readText() else "" })

            "lyricsStore" -> {

                val f = lyricsFile(args.optString(0))
                val text = args.optString(1)

                if (text.isEmpty()) {

                    f.delete()

                } else {

                    f.parentFile?.mkdirs()
                    f.writeText(text)

                }

                reply(id, true)

            }

            "lyricsBeside" -> {

                val path = args.optString(0)
                val ext = args.optString(1)

                Thread { reply(id, besideFile(path, ext)) }.start()

            }

            "lyricsFetch" -> {

                val url = args.optString(0)

                Thread { reply(id, fetchLyrics(url)) }.start()

            }

            "lyricsPick" -> {

                val i = Intent(Intent.ACTION_OPEN_DOCUMENT)

                // .lrc 는 폰마다 종류 이름이 달라서 모든 파일을 보여 준다
                i.addCategory(Intent.CATEGORY_OPENABLE)
                i.type = "*/*"
                ask(PICK_LYRICS, id, i)

            }

            // 녹음 (화면이 1초마다 소리를 보내 주면 m4a 로 압축)
            "recStart" -> reply(id, Recorder.start(act.applicationContext, args.optInt(0, 48000), args.optInt(1, 2), args.optString(2)))

            "recData" -> {

                Recorder.data(args.optString(0))
                reply(id, null)

            }

            "recStop" -> Recorder.stop(act.applicationContext) { r -> reply(id, r) }

            "saveRecording" -> reply(id, notYet("녹음은 녹음 버튼으로 해 주세요"))

            // 마이크 녹음: 권한이 없으면 먼저 묻는다
            "micStart" -> {

                if (act.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {

                    reply(id, MicRecorder.start(act.applicationContext))

                } else {

                    micWaiting = id
                    act.requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), MIC_PERMISSION)

                }

            }

            "micStop" -> Thread { reply(id, MicRecorder.stop(act.applicationContext)) }.start()

            "showMenu" -> {

                showMenu()
                reply(id, null)

            }

            "plMenuPopup" -> {

                plMenu()
                reply(id, null)

            }

            // 폰 미디어 볼륨 (볼륨 노브 = 폰 볼륨)
            "sysVolGet" -> reply(id, sysVol())

            "sysVolSet" -> {

                val am = act.getSystemService(Context.AUDIO_SERVICE) as AudioManager
                val max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
                val v = Math.round(args.optDouble(0, 0.5) * max).toInt().coerceIn(0, max)

                if (am.getStreamVolume(AudioManager.STREAM_MUSIC) != v) {

                    try {

                        am.setStreamVolume(AudioManager.STREAM_MUSIC, v, 0)

                    } catch (e: Exception) {

                        Log.w("볼륨 바꾸기 실패: " + e.message)

                    }

                }

                reply(id, null)

            }

            "minimize" -> {

                act.moveTaskToBack(true)
                reply(id, null)

            }

            "close" -> {

                reply(id, null)
                PlayService.stopNow()
                act.finishAndRemoveTask()

            }

            // PC 창 전용 기능 (안드로이드에서는 할 일 없음)
            else -> reply(id, null)

        }

    }


    // 문제 기록 (마지막 40줄) 을 창으로 보인다 → 화면을 찍어서 보내면 원인을 찾을 수 있다
    private fun showLog() {

        val f = Log.file
        val text = if (f != null && f.exists()) f.readLines().takeLast(40).joinToString("\n") else "기록이 없습니다"

        AlertDialog.Builder(act)
            .setTitle("문제 기록 (버전 " + BuildConfig.VERSION_NAME + ")")
            .setMessage(text)
            .setPositiveButton("닫기", null)
            .setNegativeButton("기록 지우기") { _, _ ->

                try {

                    f?.delete()
                    Toast.makeText(act, "문제 기록을 지웠습니다", Toast.LENGTH_SHORT).show()

                } catch (e: Exception) {

                    Toast.makeText(act, "지우지 못했습니다", Toast.LENGTH_SHORT).show()

                }

            }
            .show()

    }


    private fun notYet(text: String): JSONObject {

        return JSONObject().put("ok", false).put("error", text)

    }


    private fun writeSettings() {

        try {

            settingsFile.writeText(settings.toString(4))

        } catch (e: Exception) {

            Log.w("설정 저장 실패: " + e.message)

        }

    }


    private fun coverUrl(): Any? {

        val f = LocalMedia.coverFile(act)

        return if (f.exists()) "https://" + LocalMedia.HOST + "/cover?t=" + f.lastModified() else null

    }


    // -----------------------------------------------------------
    // 고르기 창 (파일 · 폴더 · 사진 · 재생목록)
    // -----------------------------------------------------------

    @Suppress("DEPRECATION")
    private fun ask(kind: Int, id: Int, i: Intent) {

        val old = waiting.remove(kind)

        if (old != null) {

            reply(old, null)

        }

        waiting[kind] = id

        try {

            act.startActivityForResult(i, kind)

        } catch (e: Exception) {

            Log.w("고르기 창 열기 실패: " + e.message)
            waiting.remove(kind)
            reply(id, null)

        }

    }


    // 마이크 권한을 물은 결과
    fun onPermission(code: Int, granted: Boolean) {

        if (code != MIC_PERMISSION || micWaiting < 0) {

            return

        }

        val id = micWaiting

        micWaiting = -1

        if (granted) {

            reply(id, MicRecorder.start(act.applicationContext))

        } else {

            reply(id, JSONObject().put("ok", false).put("error", "마이크 권한이 없어 녹음할 수 없습니다 (설정 → 앱 → cocoNut MP3 → 권한)"))

        }

    }


    fun onPicked(kind: Int, result: Int, data: Intent?) {

        val id = waiting.remove(kind) ?: return

        if (result != android.app.Activity.RESULT_OK || data == null) {

            reply(id, null)

            return

        }

        when (kind) {

            PICK_FILES -> reply(id, pickedFiles(data))

            PICK_FOLDER -> {

                val tree = data.data

                if (tree == null) {

                    reply(id, null)

                    return

                }

                keep(tree)

                // 폴더가 크면 오래 걸리니 뒤에서 찾는다
                Thread {

                    val out = JSONArray()

                    try {

                        listTree(tree, DocumentsContract.getTreeDocumentId(tree), out, 0)

                    } catch (e: Exception) {

                        Log.w("폴더 읽기 실패: " + e.message)

                    }

                    act.runOnUiThread { reply(id, out) }

                }.start()

            }

            PICK_COVER -> {

                try {

                    act.contentResolver.openInputStream(data.data!!)!!.use { inp ->

                        LocalMedia.coverFile(act).outputStream().use { inp.copyTo(it) }

                    }

                    reply(id, coverUrl())

                } catch (e: Exception) {

                    Log.w("앨범 사진 복사 실패: " + e.message)
                    reply(id, null)

                }

            }

            PL_LOAD -> reply(id, loadPlaylist(data.data!!))

            PICK_LYRICS -> {

                val u = data.data!!
                val r = JSONObject().put("name", nameOf(u))

                try {

                    r.put("data", readSmall(u))

                } catch (e: Exception) {

                    Log.w("가사 파일 열기 실패: " + e.message)
                    r.put("error", "가사 파일을 읽지 못했습니다")

                }

                reply(id, r)

            }

        }

    }


    // -----------------------------------------------------------
    // 가사
    // -----------------------------------------------------------

    private val LYRICS_MAX = 1024 * 1024          // 가사 파일은 1MB 까지만 (다른 파일을 잘못 골랐을 때 대비)


    // 곡마다 고른 가사 · 맞춘 시간을 두는 파일
    private fun lyricsFile(key: String): File {

        val hash = MessageDigest.getInstance("SHA-1").digest(key.toByteArray(Charsets.UTF_8))

        return File(File(act.filesDir, "lyrics"), hash.joinToString("") { "%02x".format(it) } + ".json")

    }


    private fun readSmall(u: Uri): String {

        act.contentResolver.openInputStream(u)!!.use { inp ->

            val out = ByteArrayOutputStream()
            val buf = ByteArray(8192)
            var n = inp.read(buf)

            while (n >= 0) {

                out.write(buf, 0, n)

                if (out.size() > LYRICS_MAX) {

                    throw Exception("너무 큰 파일")

                }

                n = inp.read(buf)

            }

            return Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)

        }

    }


    // 음악 파일 옆의 같은 이름 가사 파일 (폴더로 가져온 곡만 옆 파일을 볼 수 있다)
    private fun besideFile(path: String, ext: String): String {

        try {

            val u = Uri.parse(path)

            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N || !DocumentsContract.isTreeUri(u)) {

                return ""

            }

            val docId = DocumentsContract.getDocumentId(u)

            return readSmall(DocumentsContract.buildDocumentUriUsingTree(u, docId.substringBeforeLast('.') + ext))

        } catch (e: Exception) {

            // 옆에 가사 파일이 없는 것이 보통이라 기록하지 않는다
            return ""

        }

    }


    // 가사 저장소에서 찾은 결과 (JSON 글자). 실패하면 null
    private fun fetchLyrics(url: String): String? {

        if (!url.startsWith("https://lrclib.net/")) {

            return null

        }

        try {

            val c = URL(url).openConnection() as HttpURLConnection

            c.connectTimeout = 10000
            c.readTimeout = 12000
            c.setRequestProperty("User-Agent", "MP3-Player-Lyrics/1.0")

            try {

                if (c.responseCode != 200) {

                    Log.w("가사 서버 답: HTTP " + c.responseCode)

                    return null

                }

                return c.inputStream.use { it.readBytes().toString(Charsets.UTF_8) }

            } finally {

                c.disconnect()

            }

        } catch (e: Exception) {

            Log.w("가사 서버 연결 실패: " + e.message)

            return null

        }

    }


    // 고른 파일은 앱을 다시 켜도 열 수 있게 권한을 계속 갖고 있는다
    private fun keep(uri: Uri) {

        try {

            act.contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)

        } catch (e: Exception) {

            // 계속 갖고 있을 수 없는 파일 (다음 실행 때는 다시 골라야 함)

        }

    }


    private fun pickedFiles(data: Intent): JSONArray {

        val uris = ArrayList<Uri>()
        val clip = data.clipData

        if (clip != null) {

            for (k in 0 until clip.itemCount) {

                uris.add(clip.getItemAt(k).uri)

            }

        } else if (data.data != null) {

            uris.add(data.data!!)

        }

        val out = JSONArray()

        for (u in uris) {

            keep(u)
            out.put(track(u, nameOf(u)))

        }

        return out

    }


    private fun track(u: Uri, name: String): JSONObject {

        return JSONObject()
            .put("name", name)
            .put("url", LocalMedia.urlOf(u.toString()))
            .put("path", u.toString())
            .put("type", "MP3")

    }


    private fun nameOf(u: Uri): String {

        try {

            act.contentResolver.query(u, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->

                if (c.moveToFirst()) {

                    return c.getString(0)

                }

            }

        } catch (e: Exception) {

            // 이름을 못 읽으면 주소 끝부분을 쓴다

        }

        return Uri.decode(u.lastPathSegment ?: "음악").substringAfterLast('/')

    }


    // 폴더 안(하위 폴더 포함)의 음악 파일을 이름 순서로 모은다
    private fun listTree(tree: Uri, docId: String, out: JSONArray, depth: Int) {

        if (depth > 8) {

            return

        }

        val kids = DocumentsContract.buildChildDocumentsUriUsingTree(tree, docId)
        val cols = arrayOf(
            DocumentsContract.Document.COLUMN_DOCUMENT_ID,
            DocumentsContract.Document.COLUMN_DISPLAY_NAME,
            DocumentsContract.Document.COLUMN_MIME_TYPE
        )
        val dirs = ArrayList<Pair<String, String>>()
        val files = ArrayList<Pair<String, String>>()

        act.contentResolver.query(kids, cols, null, null, null)?.use { c ->

            while (c.moveToNext()) {

                val did = c.getString(0)
                val name = c.getString(1) ?: ""
                val mime = c.getString(2) ?: ""

                if (mime == DocumentsContract.Document.MIME_TYPE_DIR) {

                    dirs.add(Pair(name, did))

                } else if (AUDIO.containsMatchIn(name)) {

                    files.add(Pair(name, did))

                }

            }

        }

        files.sortBy { it.first.lowercase() }
        dirs.sortBy { it.first.lowercase() }

        for (f in files) {

            out.put(track(DocumentsContract.buildDocumentUriUsingTree(tree, f.second), f.first))

        }

        for (d in dirs) {

            listTree(tree, d.second, out, depth + 1)

        }

    }


    // -----------------------------------------------------------
    // 재생목록은 늘 한 폴더에: 음악(Music)/cocoNut/재생목록
    // -----------------------------------------------------------

    private val PL_DIR = Environment.DIRECTORY_MUSIC + "/cocoNut/재생목록"


    // 저장: 이름만 묻고 정해진 폴더에 바로 저장
    private fun askPlName(id: Int) {

        val box = EditText(act)

        box.setSingleLine()
        box.setText("내 재생목록")
        box.selectAll()

        AlertDialog.Builder(act, android.R.style.Theme_DeviceDefault_Dialog_Alert)
            .setTitle("재생목록 저장 (음악/cocoNut/재생목록)")
            .setView(box)
            .setPositiveButton("저장") { _, _ ->

                val name = box.text.toString().replace(Regex("[\\\\/:*?\"<>|\\r\\n\\t]"), " ").trim().take(80)

                reply(id, savePlaylistTo(if (name.isEmpty()) "내 재생목록" else name))

            }
            .setNegativeButton("취소") { _, _ -> reply(id, null) }
            .setOnCancelListener { reply(id, null) }
            .show()

    }


    private fun savePlaylistTo(name: String): JSONObject {

        try {

            val u = plTarget("$name.m3u8")

            return savePlaylist(u, name)

        } catch (e: Exception) {

            Log.w("재생목록 저장 실패: " + e.message)

            return JSONObject().put("ok", false).put("error", "저장하지 못했습니다: " + e.message)

        }

    }


    // 같은 이름이 있으면 그 파일에 덮어쓰고, 없으면 새로 만든다
    private fun plTarget(file: String): Uri {

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {

            val dir = plOldDir()

            dir.mkdirs()

            return Uri.fromFile(File(dir, file))

        }

        for ((n, u) in plList()) {

            if (n == file) {

                return u

            }

        }

        val v = ContentValues()

        v.put(MediaStore.MediaColumns.DISPLAY_NAME, file)
        v.put(MediaStore.MediaColumns.MIME_TYPE, "audio/x-mpegurl")
        v.put(MediaStore.MediaColumns.RELATIVE_PATH, PL_DIR)

        return act.contentResolver.insert(MediaStore.Files.getContentUri("external"), v) ?: throw Exception("저장할 곳을 만들지 못했습니다")

    }


    // 안드로이드 9 이하: 앱 전용 음악 폴더 안
    private fun plOldDir(): File {

        return File(act.getExternalFilesDir(Environment.DIRECTORY_MUSIC), "cocoNut/재생목록")

    }


    // 폴더 안의 재생목록 (이름, 주소). 최근 것부터
    private fun plList(): List<Pair<String, Uri>> {

        val out = ArrayList<Pair<String, Uri>>()

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {

            val files = plOldDir().listFiles() ?: return out

            for (f in files.sortedByDescending { it.lastModified() }) {

                if (f.name.endsWith(".m3u8", true) || f.name.endsWith(".m3u", true)) {

                    out.add(Pair(f.name, Uri.fromFile(f)))

                }

            }

            return out

        }

        try {

            val base = MediaStore.Files.getContentUri("external")
            val cols = arrayOf(MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DISPLAY_NAME)
            val where = MediaStore.MediaColumns.RELATIVE_PATH + "=?"

            act.contentResolver.query(base, cols, where, arrayOf("$PL_DIR/"), MediaStore.MediaColumns.DATE_MODIFIED + " DESC")?.use { c ->

                while (c.moveToNext()) {

                    val n = c.getString(1) ?: continue

                    if (n.endsWith(".m3u8", true) || n.endsWith(".m3u", true)) {

                        out.add(Pair(n, ContentUris.withAppendedId(base, c.getLong(0))))

                    }

                }

            }

        } catch (e: Exception) {

            Log.w("재생목록 폴더 읽기 실패: " + e.message)

        }

        return out

    }


    // 불러오기: 정해진 폴더의 목록을 보여 준다. 맨 끝은 다른 곳에서 찾기
    private fun pickPlaylist(id: Int) {

        val list = plList()

        if (list.isEmpty()) {

            Toast.makeText(act, "음악/cocoNut/재생목록 에 저장된 재생목록이 없습니다", Toast.LENGTH_LONG).show()
            plPicker(id)

            return

        }

        val labels = list.map { it.first.substringBeforeLast('.') }.toMutableList()

        labels.add("다른 곳에서 찾기...")

        AlertDialog.Builder(act, android.R.style.Theme_DeviceDefault_Dialog_Alert)
            .setTitle("재생목록 불러오기")
            .setItems(labels.toTypedArray()) { _, which ->

                if (which < list.size) {

                    reply(id, loadPlaylist(list[which].second))

                } else {

                    plPicker(id)

                }

            }
            .setOnCancelListener { reply(id, null) }
            .show()

    }


    private fun plPicker(id: Int) {

        val i = Intent(Intent.ACTION_OPEN_DOCUMENT)

        i.addCategory(Intent.CATEGORY_OPENABLE)
        i.type = "*/*"

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {

            i.putExtra(DocumentsContract.EXTRA_INITIAL_URI, DocumentsContract.buildDocumentUri("com.android.externalstorage.documents", "primary:$PL_DIR"))

        }

        ask(PL_LOAD, id, i)

    }


    // -----------------------------------------------------------
    // 재생목록 (M3U8): PC 버전과 같은 모양으로 저장 · 읽기
    // -----------------------------------------------------------

    private fun savePlaylist(u: Uri, name: String): JSONObject {

        val items = plItems ?: JSONArray()
        val lines = ArrayList<String>()

        lines.add("#EXTM3U")

        for (k in 0 until items.length()) {

            val t = items.optJSONObject(k) ?: continue
            val where = if (t.optString("type") == "YT") t.optString("link") else t.optString("path")

            if (where.isEmpty()) {

                continue

            }

            val len = Math.round(t.optDouble("len", 0.0)).toInt()

            lines.add("#EXTINF:" + (if (len > 0) len else -1) + "," + t.optString("name").replace(Regex("[\\r\\n]"), " "))
            lines.add(where)

        }

        try {

            act.contentResolver.openOutputStream(u, "wt")!!.use {

                it.write((lines.joinToString("\r\n") + "\r\n").toByteArray(Charsets.UTF_8))

            }

        } catch (e: Exception) {

            Log.w("재생목록 저장 실패: " + e.message)

            return JSONObject().put("ok", false).put("error", "저장하지 못했습니다: " + e.message)

        }

        return JSONObject()
            .put("ok", true)
            .put("name", name)
            .put("count", (lines.size - 1) / 2)

    }


    private fun loadPlaylist(u: Uri): JSONObject {

        val text: String

        try {

            text = act.contentResolver.openInputStream(u)!!.use { it.readBytes().toString(Charsets.UTF_8) }

        } catch (e: Exception) {

            return JSONObject().put("ok", false).put("error", "재생목록을 읽지 못했습니다: " + e.message)

        }

        val items = JSONArray()
        var missing = 0
        var title = ""
        var len = 0

        for (raw in text.replace("\uFEFF", "").split('\n')) {

            val line = raw.trim()

            if (line.isEmpty()) {

                continue

            }

            if (line.startsWith("#EXTINF:")) {

                val body = line.substring(8)

                len = body.substringBefore(",").trim().toIntOrNull() ?: 0
                title = body.substringAfter(",", "").trim()

                continue

            }

            if (line.startsWith("#")) {

                continue

            }

            if (line.startsWith("http://") || line.startsWith("https://")) {

                items.put(JSONObject().put("type", "YT").put("name", title.ifEmpty { line }).put("link", line).put("url", "").put("len", maxOf(len, 0)))

            } else if (line.startsWith("content://") && canOpen(Uri.parse(line))) {

                val t = track(Uri.parse(line), title.ifEmpty { nameOf(Uri.parse(line)) })

                items.put(t.put("len", maxOf(len, 0)))

            } else {

                // PC 에서 만든 목록의 C:\... 파일이나 지워진 파일
                missing++

            }

            title = ""
            len = 0

        }

        return JSONObject()
            .put("ok", true)
            .put("name", nameOf(u).substringBeforeLast('.'))
            .put("items", items)
            .put("missing", missing)

    }


    private fun canOpen(u: Uri): Boolean {

        return try {

            act.contentResolver.openAssetFileDescriptor(u, "r")?.close()
            true

        } catch (e: Exception) {

            false

        }

    }


    // -----------------------------------------------------------
    // 메뉴 (PC 의 마우스 오른쪽 버튼 메뉴 = 화면 길게 누르기)
    // -----------------------------------------------------------

    private fun showMenu() {

        val skin = settings.optString("skin", "skin1")
        val hasCover = LocalMedia.coverFile(act).exists()
        val labels = ArrayList<String>()
        val acts = ArrayList<() -> Unit>()

        fun add(label: String, f: () -> Unit) {

            labels.add(label)
            acts.add(f)

        }

        // 세로 화면이면 세로 스킨, 가로 화면이면 가로 스킨을 고른다
        val portrait = act.resources.configuration.orientation == Configuration.ORIENTATION_PORTRAIT
        val pskin = settings.optString("pskin", "p2")

        if (portrait) {

            add((if (pskin == "p2") "● " else "○ ") + "세로 스킨 1 · 카세트 데크") { emit("skin:change", "p2") }
            add((if (pskin == "p1") "● " else "○ ") + "세로 스킨 2 · LP 플레이어") { emit("skin:change", "p1") }

        } else {

            add((if (skin == "skin1") "● " else "○ ") + "스킨 1 · 라디오 붐박스") { emit("skin:change", "skin1") }
            add((if (skin == "skin2") "● " else "○ ") + "스킨 2 · MP3 & YouTube") { emit("skin:change", "skin2") }

        }

        add("재생목록 저장하기...") { emit("pl:menu", "save") }
        add("재생목록 불러오기...") { emit("pl:menu", "load") }
        add("도움말") { emit("help:toggle", null) }

        // 앨범 사진 자리가 있는 스킨만
        if ((!portrait && skin == "skin2") || (portrait && pskin == "p1")) {

            add("앨범 사진 바꾸기...") { emit("cover:menu", "pick") }

            if (hasCover) {

                add("앨범 사진 원래대로") { emit("cover:menu", "reset") }

            }

        }

        add("화면 내리기 (소리는 계속)") { act.moveTaskToBack(true) }
        add("종료") { act.finishAndRemoveTask() }

        AlertDialog.Builder(act, android.R.style.Theme_DeviceDefault_Dialog_Alert)
            .setTitle("cocoNut MP3 " + BuildConfig.VERSION_NAME)
            .setItems(labels.toTypedArray()) { _, which -> acts[which]() }
            .show()

    }


    private fun plMenu() {

        AlertDialog.Builder(act, android.R.style.Theme_DeviceDefault_Dialog_Alert)
            .setItems(arrayOf("재생목록 불러오기...", "재생목록 저장하기...")) { _, which ->

                emit("pl:menu", if (which == 0) "load" else "save")

            }
            .show()

    }


    fun openExternal(url: String) {

        try {

            act.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))

        } catch (e: Exception) {

            Log.w("링크 열기 실패: " + url)

        }

    }


    // -----------------------------------------------------------
    // 화면으로 돌려주기
    // -----------------------------------------------------------

    private fun reply(id: Int, value: Any?) {

        send("window.__androidReply(" + id + "," + JSONObject.quote(json(value)) + ")")

    }


    // 폰 미디어 볼륨: { v: 0~1, step: 한 칸 크기 }
    fun sysVol(): JSONObject {

        val am = act.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC).coerceAtLeast(1)
        val cur = am.getStreamVolume(AudioManager.STREAM_MUSIC)

        return JSONObject().put("v", cur.toDouble() / max).put("step", 1.0 / max)

    }


    fun emit(name: String, value: Any?) {

        send("window.__androidEvent && window.__androidEvent(" + JSONObject.quote(name) + "," + JSONObject.quote(json(value)) + ")")

    }


    private fun json(v: Any?): String {

        return when (v) {

            null -> "null"
            is JSONObject -> v.toString()
            is JSONArray -> v.toString()
            is String -> JSONObject.quote(v)
            else -> v.toString()

        }

    }


    private fun send(js: String) {

        act.web.post { act.web.evaluateJavascript(js, null) }

    }

}
