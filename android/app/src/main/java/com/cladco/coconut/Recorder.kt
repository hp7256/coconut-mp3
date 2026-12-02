package com.cladco.coconut

import android.content.ContentValues
import android.content.Context
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaFormat
import android.media.MediaMuxer
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors

// 녹음: 화면(JS)이 지금 나오는 소리(이퀄라이저 · 볼륨 거친 소리)를 1초마다 보내 주면
// 안드로이드가 AAC 로 압축해 m4a 파일로 만들고, 다 끝나면 휴대폰 음악 폴더(Music/cocoNut)에 저장한다
// (휴대폰에는 MP3 압축기가 없어서 m4a. 음질은 192kbps, 어느 휴대폰 · PC 에서나 재생됨)

object Recorder {

    private const val TIMEOUT = 10000L

    private val work = Executors.newSingleThreadExecutor()
    private var codec: MediaCodec? = null
    private var muxer: MediaMuxer? = null
    private var track = -1
    private var started = false
    private var file: File? = null
    private var label = ""
    private var rate = 48000
    private var ch = 2
    private var samples = 0L
    private var t0 = 0L


    // -----------------------------------------------------------
    // 시작 (화면의 소리 빠르기 · 채널 수를 받는다)
    // -----------------------------------------------------------

    fun start(ctx: Context, sampleRate: Int, channels: Int, name: String): JSONObject {

        return try {

            work.submit<Unit> {

                close()

                rate = sampleRate
                ch = channels
                label = name
                samples = 0L
                track = -1
                started = false
                t0 = System.currentTimeMillis()

                val f = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, rate, ch)

                f.setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC)
                f.setInteger(MediaFormat.KEY_BIT_RATE, 192000)
                f.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 65536)

                val c = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC)

                c.configure(f, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
                c.start()
                codec = c

                val out = File(ctx.cacheDir, "rec-" + System.currentTimeMillis() + ".m4a")

                file = out
                muxer = MediaMuxer(out.path, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)

            }.get()

            Log.w("녹음 시작 " + sampleRate + "Hz " + channels + "ch")
            JSONObject().put("ok", true)

        } catch (e: Exception) {

            Log.w("녹음 시작 실패 : " + e.message)
            JSONObject().put("ok", false).put("error", "녹음을 시작하지 못했습니다 (" + e.message + ")")

        }

    }


    // -----------------------------------------------------------
    // 소리 받기 (base64 로 된 16비트 소리)
    // -----------------------------------------------------------

    fun data(b64: String) {

        val pcm = try {

            Base64.decode(b64, Base64.DEFAULT)

        } catch (e: Exception) {

            return

        }

        work.execute {

            try {

                feed(pcm, false)

            } catch (e: Exception) {

                Log.w("녹음 중 오류 : " + e.message)

            }

        }

    }


    private fun feed(pcm: ByteArray, end: Boolean) {

        val c = codec ?: return
        var p = 0

        while (p < pcm.size || end) {

            val ii = c.dequeueInputBuffer(TIMEOUT)

            if (ii >= 0) {

                val buf = c.getInputBuffer(ii)!!

                buf.clear()

                val n = minOf(buf.remaining(), pcm.size - p)
                val pts = samples * 1000000L / rate

                if (n > 0) {

                    buf.put(pcm, p, n)
                    p += n
                    samples += n / (2 * ch)

                }

                if (end && p >= pcm.size) {

                    c.queueInputBuffer(ii, 0, n, pts, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                    drain(true)

                    return

                }

                c.queueInputBuffer(ii, 0, n, pts, 0)

            }

            drain(false)

        }

    }


    // 압축된 소리를 파일에 쓴다
    private fun drain(end: Boolean) {

        val c = codec ?: return
        val m = muxer ?: return
        val info = MediaCodec.BufferInfo()

        while (true) {

            val oi = c.dequeueOutputBuffer(info, if (end) TIMEOUT else 0)

            if (oi == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {

                track = m.addTrack(c.outputFormat)
                m.start()
                started = true

            } else if (oi >= 0) {

                val buf = c.getOutputBuffer(oi)!!

                if ((info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG) == 0 && info.size > 0 && started) {

                    buf.position(info.offset)
                    buf.limit(info.offset + info.size)
                    m.writeSampleData(track, buf, info)

                }

                c.releaseOutputBuffer(oi, false)

                if ((info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) {

                    return

                }

            } else if (oi == MediaCodec.INFO_TRY_AGAIN_LATER) {

                if (!end) {

                    return

                }

            }

        }

    }


    private fun close() {

        try {

            codec?.stop()

        } catch (e: Exception) {

            // 이미 멈춘 경우

        }

        try {

            codec?.release()

            if (started) {

                muxer?.stop()

            }

            muxer?.release()

        } catch (e: Exception) {

            Log.w("녹음 닫기 오류 : " + e.message)

        }

        codec = null
        muxer = null
        started = false

    }


    // -----------------------------------------------------------
    // 멈추고 저장 → 목록에 넣을 곡 정보
    // -----------------------------------------------------------

    fun stop(ctx: Context, done: (JSONObject) -> Unit) {

        work.execute {

            val r = try {

                feed(ByteArray(0), true)

                val ok = started && samples > 0

                close()

                val f = file ?: throw Exception("녹음 파일 없음")

                if (!ok) {

                    f.delete()
                    throw Exception("녹음된 소리가 없습니다")

                }

                save(ctx, f)

            } catch (e: Exception) {

                Log.w("녹음 저장 실패 : " + e.message)
                close()
                JSONObject().put("ok", false).put("error", "녹음 저장 실패 (" + e.message + ")")

            }

            done(r)

        }

    }


    private fun save(ctx: Context, f: File): JSONObject {

        val time = SimpleDateFormat("yyyyMMdd-HHmmss", Locale.KOREA).format(Date(t0))
        val clean = label.replace(Regex("[\\\\/:*?\"<>|\\r\\n\\t]"), " ").replace(Regex("\\s+"), " ").trim().take(80)
        val name = (if (clean.isEmpty()) "녹음" else "녹음 " + clean) + " " + time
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

        val sec = samples / rate

        Log.w("녹음 저장 " + sec + "초 : " + name)

        return JSONObject()
            .put("ok", true)
            .put("name", name)
            .put("url", LocalMedia.urlOf(target.toString()))
            .put("path", target.toString())
            .put("type", "MP3")
            .put("len", sec)

    }

}
