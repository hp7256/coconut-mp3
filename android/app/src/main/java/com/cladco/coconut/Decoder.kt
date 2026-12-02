package com.cladco.coconut

import android.content.Context
import android.media.AudioFormat
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import android.webkit.WebResourceResponse
import java.io.InputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.TimeUnit

// 예비 재생 방식: 휴대폰 화면(WebView)이 AAC(m4a · 라디오) 소리를 못 풀 때
// 안드로이드가 직접 소리를 풀어(MediaCodec) 그냥 소리(PCM WAV)로 넘겨 준다
// 같은 주소 안이라 이퀄라이저 · VU · 스펙트럼도 그대로 동작한다
//
//   /pcm?u=<파일 주소>       : 휴대폰 음악 파일 (앞뒤로 건너뛰기 됨)
//   /pcmradio?id=<방송 id>   : 라디오 (RadioStream 이 이어 붙인 AAC 를 풀어서)

object Decoder {

    private const val TIMEOUT = 10000L


    // -----------------------------------------------------------
    // 화면 재생기가 읽어 가는 통로 (꽉 차면 만드는 쪽이 기다린다)
    // -----------------------------------------------------------

    class Pipe(private var left: Long, private val onClose: () -> Unit) : InputStream() {

        private val q = ArrayBlockingQueue<ByteArray>(64)
        private var cur: ByteArray? = null
        private var pos = 0


        // 안드로이드 화면 엔진은 available() 을 "파일 길이"로 쓴다 (0 이면 빈 파일로 보고 포기)
        // 길이를 아는 소리는 남은 길이, 끝없는 소리(라디오)는 아주 크게
        override fun available(): Int {

            return if (left < 0) Int.MAX_VALUE else minOf(left, Int.MAX_VALUE.toLong()).toInt()

        }

        @Volatile
        var closed = false

        @Volatile
        private var done = false


        fun put(b: ByteArray): Boolean {

            while (!closed) {

                if (q.offer(b, 500, TimeUnit.MILLISECONDS)) {

                    return true

                }

            }

            return false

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

                    if (left > 0) {

                        left = maxOf(0L, left - n)

                    }

                    return n

                }

                if (closed || (done && q.isEmpty())) {

                    return -1

                }

                cur = q.poll(500, TimeUnit.MILLISECONDS)
                pos = 0

            }

        }


        override fun close() {

            if (!closed) {

                closed = true
                onClose()

            }

        }

    }


    private fun wavHeader(rate: Int, ch: Int, dataLen: Long): ByteArray {

        val b = ByteBuffer.allocate(44).order(ByteOrder.LITTLE_ENDIAN)
        val d = minOf(dataLen, 0x7FFF0000L).toInt()

        b.put("RIFF".toByteArray())
        b.putInt(d + 36)
        b.put("WAVE".toByteArray())
        b.put("fmt ".toByteArray())
        b.putInt(16)
        b.putShort(1)
        b.putShort(ch.toShort())
        b.putInt(rate)
        b.putInt(rate * ch * 2)
        b.putShort((ch * 2).toShort())
        b.putShort(16)
        b.put("data".toByteArray())
        b.putInt(d)

        return b.array()

    }


    // 풀린 소리 → 16비트 바이트 (드물게 실수(float)로 나오는 휴대폰도 있다)
    private fun pcmBytes(buf: ByteBuffer, info: MediaCodec.BufferInfo, float: Boolean): ByteArray {

        buf.position(info.offset)
        buf.limit(info.offset + info.size)

        if (!float) {

            val out = ByteArray(info.size)

            buf.get(out)

            return out

        }

        val fb = buf.order(ByteOrder.nativeOrder()).asFloatBuffer()
        val out = ByteBuffer.allocate(fb.remaining() * 2).order(ByteOrder.LITTLE_ENDIAN)

        while (fb.hasRemaining()) {

            val v = (fb.get().coerceIn(-1f, 1f) * 32767f).toInt()

            out.putShort(v.toShort())

        }

        return out.array()

    }


    private fun isFloat(f: MediaFormat): Boolean {

        return f.containsKey("pcm-encoding") && f.getInteger("pcm-encoding") == AudioFormat.ENCODING_PCM_FLOAT

    }


    private fun headers(): HashMap<String, String> {

        val h = HashMap<String, String>()

        h["Access-Control-Allow-Origin"] = "*"
        h["Cache-Control"] = "no-store"

        return h

    }


    private fun fail(code: Int, why: String): WebResourceResponse {

        Log.w("예비 재생 실패 : " + why)

        return WebResourceResponse("text/plain", "utf-8", code, why, headers(), null)

    }


    // -----------------------------------------------------------
    // 휴대폰 음악 파일
    // -----------------------------------------------------------

    private class Dec(val ex: MediaExtractor, val codec: MediaCodec, val rate: Int, val ch: Int, val float: Boolean, val durUs: Long)


    private fun openFile(ctx: Context, uri: Uri): Dec {

        val ex = MediaExtractor()

        ex.setDataSource(ctx, uri, null)

        var track = -1

        for (n in 0 until ex.trackCount) {

            if ((ex.getTrackFormat(n).getString(MediaFormat.KEY_MIME) ?: "").startsWith("audio/")) {

                track = n
                break

            }

        }

        if (track < 0) {

            ex.release()
            throw Exception("소리가 없는 파일")

        }

        ex.selectTrack(track)

        val fmt = ex.getTrackFormat(track)
        val codec = MediaCodec.createDecoderByType(fmt.getString(MediaFormat.KEY_MIME)!!)

        codec.configure(fmt, null, null, 0)
        codec.start()

        val durUs = if (fmt.containsKey(MediaFormat.KEY_DURATION)) fmt.getLong(MediaFormat.KEY_DURATION) else 0L
        var rate = fmt.getInteger(MediaFormat.KEY_SAMPLE_RATE)
        var ch = fmt.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
        var float = false

        // 실제로 풀리는 모양(HE-AAC 은 2배 빠르기로 나온다)을 조금 풀어 보고 정한다
        val info = MediaCodec.BufferInfo()
        var tries = 0

        while (tries++ < 200) {

            val ii = codec.dequeueInputBuffer(TIMEOUT)

            if (ii >= 0) {

                val n = ex.readSampleData(codec.getInputBuffer(ii)!!, 0)

                if (n < 0) {

                    codec.queueInputBuffer(ii, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)

                } else {

                    codec.queueInputBuffer(ii, 0, n, ex.sampleTime, 0)
                    ex.advance()

                }

            }

            val oi = codec.dequeueOutputBuffer(info, TIMEOUT)

            if (oi == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {

                val of = codec.outputFormat

                rate = of.getInteger(MediaFormat.KEY_SAMPLE_RATE)
                ch = of.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
                float = isFloat(of)

                break

            } else if (oi >= 0) {

                codec.releaseOutputBuffer(oi, false)
                break

            }

        }

        return Dec(ex, codec, rate, ch, float, durUs)

    }


    fun serveFile(ctx: Context, u: String?, req: Map<String, String>): WebResourceResponse {

        if (u.isNullOrEmpty()) {

            return fail(400, "Bad Request")

        }

        val d: Dec

        try {

            d = openFile(ctx, Uri.parse(u))

        } catch (e: Exception) {

            return fail(404, "파일을 풀지 못함 " + e.message)

        }

        val frame = d.ch * 2
        val perSec = d.rate.toLong() * frame
        val dataLen = d.durUs * perSec / 1000000L / frame * frame
        val total = 44 + dataLen

        // 부분 요청 "bytes=시작-끝"
        val range = req.entries.firstOrNull { it.key.equals("Range", true) }?.value
        val spec = range?.substringAfter("=")?.substringBefore(",")?.trim() ?: ""
        var start = spec.substringBefore("-").toLongOrNull() ?: 0L
        var end = spec.substringAfter("-", "").toLongOrNull() ?: (total - 1)

        if (end >= total) {

            end = total - 1

        }

        if (start > end) {

            start = end

        }

        val len = end - start + 1
        val pcmStart = maxOf(0L, start - 44) / frame * frame
        val startUs = pcmStart * 1000000L / perSec
        val head = wavHeader(d.rate, d.ch, dataLen)

        d.ex.seekTo(startUs, MediaExtractor.SEEK_TO_PREVIOUS_SYNC)
        d.codec.flush()

        val pipe = Pipe(len) {}

        Thread {

            try {

                var left = len
                val info = MediaCodec.BufferInfo()
                var inDone = false
                var outDone = false
                var float = d.float

                // 머리(44 바이트) 중 요청한 부분
                if (start < 44) {

                    val h = head.copyOfRange(start.toInt(), minOf(44L, end + 1).toInt())

                    pipe.put(h)
                    left -= h.size

                }

                // 앞으로 건너뛴 자리보다 앞선 소리는 버린다
                var skip = maxOf(0L, start - 44) - pcmStart

                while (left > 0 && !pipe.closed && !outDone) {

                    if (!inDone) {

                        val ii = d.codec.dequeueInputBuffer(TIMEOUT)

                        if (ii >= 0) {

                            val n = d.ex.readSampleData(d.codec.getInputBuffer(ii)!!, 0)

                            if (n < 0) {

                                d.codec.queueInputBuffer(ii, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                                inDone = true

                            } else {

                                d.codec.queueInputBuffer(ii, 0, n, d.ex.sampleTime, 0)
                                d.ex.advance()

                            }

                        }

                    }

                    val oi = d.codec.dequeueOutputBuffer(info, TIMEOUT)

                    if (oi == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {

                        float = isFloat(d.codec.outputFormat)

                    } else if (oi >= 0) {

                        var b = pcmBytes(d.codec.getOutputBuffer(oi)!!, info, float)

                        if ((info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) {

                            outDone = true

                        }

                        d.codec.releaseOutputBuffer(oi, false)

                        // 건너뛴 자리 앞의 소리 (시간으로 계산)
                        if (info.presentationTimeUs < startUs && skip == 0L) {

                            skip = (startUs - info.presentationTimeUs) * perSec / 1000000L / frame * frame

                        }

                        if (skip > 0) {

                            val cut = minOf(skip, b.size.toLong()).toInt()

                            b = b.copyOfRange(cut, b.size)
                            skip -= cut

                        }

                        if (b.size > left) {

                            b = b.copyOf(left.toInt())

                        }

                        if (b.isNotEmpty()) {

                            pipe.put(b)
                            left -= b.size

                        }

                    }

                }

                // 약속한 길이보다 짧게 끝나면 조용한 소리로 채운다 (재생기가 헷갈리지 않게)
                while (left > 0 && !pipe.closed) {

                    val z = ByteArray(minOf(left, 65536L).toInt())

                    pipe.put(z)
                    left -= z.size

                }

            } catch (e: Exception) {

                Log.w("예비 재생 중 오류 : " + e.message)

            } finally {

                pipe.finish()

                try {

                    d.codec.stop()
                    d.codec.release()
                    d.ex.release()

                } catch (e: Exception) {

                    // 닫기 실패는 무시

                }

            }

        }.start()

        val h = headers()

        h["Accept-Ranges"] = "bytes"
        h["Content-Length"] = len.toString()

        if (range == null) {

            return WebResourceResponse("audio/wav", null, 200, "OK", h, pipe)

        }

        h["Content-Range"] = "bytes " + start + "-" + end + "/" + total

        return WebResourceResponse("audio/wav", null, 206, "Partial Content", h, Ranged(pipe, start, len))

    }


    // -----------------------------------------------------------
    // 라디오 : 이어 붙인 AAC(ADTS) 를 한 조각씩 풀어서 끝없는 WAV 로
    // -----------------------------------------------------------

    private val RATES = intArrayOf(96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350)


    private fun readFully(s: InputStream, b: ByteArray, off: Int, len: Int): Boolean {

        var p = 0

        while (p < len) {

            val n = s.read(b, off + p, len - p)

            if (n < 0) {

                return false

            }

            p += n

        }

        return true

    }


    fun serveRadio(id: String?): WebResourceResponse {

        val src = RadioStream.serve(id).data ?: return fail(502, "라디오 연결 실패")
        val pipe = Pipe(-1L) { src.close() }

        Thread {

            var codec: MediaCodec? = null

            try {

                val hdr = ByteArray(9)
                val body = ByteArray(8192)
                val info = MediaCodec.BufferInfo()
                var rate = 44100
                var wrote = false
                var float = false
                var frames = 0L

                while (!pipe.closed) {

                    // 동기 글자 0xFFF 찾기
                    if (!readFully(src, hdr, 0, 1)) {

                        break

                    }

                    if (hdr[0] != 0xFF.toByte()) {

                        continue

                    }

                    if (!readFully(src, hdr, 1, 1)) {

                        break

                    }

                    if ((hdr[1].toInt() and 0xF0) != 0xF0) {

                        continue

                    }

                    if (!readFully(src, hdr, 2, 5)) {

                        break

                    }

                    val noCrc = (hdr[1].toInt() and 0x01) == 1
                    val ot = ((hdr[2].toInt() shr 6) and 0x03) + 1
                    val sfi = (hdr[2].toInt() shr 2) and 0x0F
                    val chc = ((hdr[2].toInt() and 0x01) shl 2) or ((hdr[3].toInt() shr 6) and 0x03)
                    val flen = ((hdr[3].toInt() and 0x03) shl 11) or ((hdr[4].toInt() and 0xFF) shl 3) or ((hdr[5].toInt() and 0xE0) shr 5)
                    val hlen = if (noCrc) 7 else 9

                    if (!noCrc && !readFully(src, hdr, 7, 2)) {

                        break

                    }

                    val blen = flen - hlen

                    if (sfi >= RATES.size || blen <= 0 || blen > body.size) {

                        continue

                    }

                    if (!readFully(src, body, 0, blen)) {

                        break

                    }

                    // 첫 조각에서 소리 풀기 장치를 만든다
                    if (codec == null) {

                        rate = RATES[sfi]

                        val f = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, rate, maxOf(1, chc))
                        val csd = byteArrayOf(((ot shl 3) or (sfi shr 1)).toByte(), (((sfi and 1) shl 7) or (chc shl 3)).toByte())

                        f.setByteBuffer("csd-0", ByteBuffer.wrap(csd))
                        codec = MediaCodec.createDecoderByType(MediaFormat.MIMETYPE_AUDIO_AAC)
                        codec.configure(f, null, null, 0)
                        codec.start()
                        Log.w("라디오 예비 재생 시작 : " + rate + "Hz " + chc + "ch 종류 " + ot)

                    }

                    val c = codec!!
                    val ii = c.dequeueInputBuffer(TIMEOUT)

                    if (ii >= 0) {

                        val ib = c.getInputBuffer(ii)!!

                        ib.clear()
                        ib.put(body, 0, blen)
                        c.queueInputBuffer(ii, 0, blen, frames * 1024L * 1000000L / rate, 0)
                        frames++

                    }

                    // 나온 소리를 모두 꺼낸다
                    while (true) {

                        val oi = c.dequeueOutputBuffer(info, 0)

                        if (oi == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {

                            val of = c.outputFormat

                            float = isFloat(of)

                            if (!wrote) {

                                pipe.put(wavHeader(of.getInteger(MediaFormat.KEY_SAMPLE_RATE), of.getInteger(MediaFormat.KEY_CHANNEL_COUNT), 0x7FFF0000L))
                                wrote = true

                            }

                        } else if (oi >= 0) {

                            if (!wrote) {

                                pipe.put(wavHeader(rate, maxOf(1, chc), 0x7FFF0000L))
                                wrote = true

                            }

                            val b = pcmBytes(c.getOutputBuffer(oi)!!, info, float)

                            c.releaseOutputBuffer(oi, false)

                            if (b.isNotEmpty()) {

                                pipe.put(b)

                            }

                        } else {

                            break

                        }

                    }

                }

            } catch (e: Exception) {

                Log.w("라디오 예비 재생 오류 : " + e.message)

            } finally {

                pipe.finish()

                try {

                    codec?.stop()
                    codec?.release()

                } catch (e: Exception) {

                    // 닫기 실패는 무시

                }

            }

        }.start()

        return WebResourceResponse("audio/wav", null, 200, "OK", headers(), pipe)

    }

}
