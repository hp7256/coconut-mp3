package com.cladco.coconut

import android.content.ContentValues
import android.content.Context
import android.media.MediaRecorder
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

// 마이크 녹음 (목소리 · 주변 소리)
// 휴대폰 마이크 소리를 AAC m4a 로 바로 녹음하고, 끝나면 음악 폴더(Music/cocoNut)에 저장한다

object MicRecorder {

    private var rec: MediaRecorder? = null
    private var file: File? = null
    private var t0 = 0L


    fun running(): Boolean {

        return rec != null

    }


    // -----------------------------------------------------------
    // 시작 (마이크 권한은 Bridge 가 먼저 받아 둔다)
    // -----------------------------------------------------------

    @Suppress("DEPRECATION")
    fun start(ctx: Context): JSONObject {

        close()

        return try {

            val out = File(ctx.cacheDir, "mic-" + System.currentTimeMillis() + ".m4a")
            val r = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) MediaRecorder(ctx) else MediaRecorder()

            r.setAudioSource(MediaRecorder.AudioSource.MIC)
            r.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            r.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
            r.setAudioSamplingRate(44100)
            r.setAudioChannels(1)
            r.setAudioEncodingBitRate(128000)
            r.setOutputFile(out.path)
            r.prepare()
            r.start()

            rec = r
            file = out
            t0 = System.currentTimeMillis()

            JSONObject().put("ok", true)

        } catch (e: Exception) {

            Log.w("마이크 녹음 시작 실패: " + e.message)
            close()

            JSONObject().put("ok", false).put("error", "마이크 녹음을 시작하지 못했습니다: " + e.message)

        }

    }


    // -----------------------------------------------------------
    // 끝 → 음악 폴더에 저장
    // -----------------------------------------------------------

    fun stop(ctx: Context): JSONObject {

        val r = rec ?: return JSONObject().put("ok", false).put("error", "녹음 중이 아닙니다")
        val f = file
        val sec = (System.currentTimeMillis() - t0) / 1000

        rec = null
        file = null

        try {

            r.stop()

        } catch (e: Exception) {

            // 너무 짧으면 stop 에서 실패한다
            r.release()
            f?.delete()

            return JSONObject().put("ok", false).put("error", "녹음이 너무 짧습니다")

        }

        r.release()

        if (f == null || !f.exists()) {

            return JSONObject().put("ok", false).put("error", "녹음 파일이 없습니다")

        }

        return try {

            save(ctx, f, sec)

        } catch (e: Exception) {

            Log.w("마이크 녹음 저장 실패: " + e.message)

            JSONObject().put("ok", false).put("error", "녹음을 저장하지 못했습니다: " + e.message)

        }

    }


    private fun save(ctx: Context, f: File, sec: Long): JSONObject {

        val time = SimpleDateFormat("yyyyMMdd-HHmmss", Locale.KOREA).format(Date(t0))
        val name = "마이크 녹음 $time"
        val target: Uri

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {

            val v = ContentValues()

            v.put(MediaStore.Audio.Media.DISPLAY_NAME, "$name.m4a")
            v.put(MediaStore.Audio.Media.MIME_TYPE, "audio/mp4")
            v.put(MediaStore.Audio.Media.RELATIVE_PATH, Environment.DIRECTORY_MUSIC + "/cocoNut")
            v.put(MediaStore.Audio.Media.IS_PENDING, 1)

            target = ctx.contentResolver.insert(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, v) ?: throw Exception("저장할 곳을 만들지 못했습니다")

            ctx.contentResolver.openOutputStream(target).use { o ->

                FileInputStream(f).use { it.copyTo(o!!) }

            }

            val done = ContentValues()

            done.put(MediaStore.Audio.Media.IS_PENDING, 0)
            ctx.contentResolver.update(target, done, null, null)

        } else {

            val dir = File(ctx.getExternalFilesDir(Environment.DIRECTORY_MUSIC), "cocoNut")

            dir.mkdirs()

            val out = File(dir, "$name.m4a")

            FileInputStream(f).use { i -> FileOutputStream(out).use { o -> i.copyTo(o) } }
            target = Uri.fromFile(out)

        }

        f.delete()
        Log.w("마이크 녹음 저장 " + sec + "초 : " + name)

        return JSONObject()
            .put("ok", true)
            .put("name", name)
            .put("url", LocalMedia.urlOf(target.toString()))
            .put("path", target.toString())
            .put("type", "MP3")
            .put("len", sec)

    }


    // 앱을 끄거나 다시 시작할 때
    fun close() {

        val r = rec

        rec = null

        if (r != null) {

            try {

                r.stop()

            } catch (e: Exception) {

                // 무시

            }

            r.release()

        }

        file?.delete()
        file = null

    }

}
