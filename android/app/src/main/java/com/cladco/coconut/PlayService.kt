package com.cladco.coconut

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.media.AudioManager
import android.net.wifi.WifiManager
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.support.v4.media.MediaMetadataCompat
import android.support.v4.media.session.MediaSessionCompat
import android.support.v4.media.session.PlaybackStateCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import androidx.media.app.NotificationCompat.MediaStyle

// 화면이 꺼지거나 다른 앱으로 가도 소리가 계속 나게 하는 재생 서비스
// - 알림창 · 잠금화면에 곡 이름과 ◀◀ ▶/❚❚ ▶▶ 버튼
// - 이어폰 · 블루투스 버튼, 이어폰을 뽑으면 일시정지
// - 버튼을 누르면 화면(JS)에 "media:key" 로 알려 준다 → 붐박스 버튼을 누른 것과 같다

class PlayService : Service() {

    companion object {

        private const val CHANNEL = "play"
        private const val NOTE_ID = 7
        private const val ACT_KEY = "com.cladco.coconut.KEY"

        var instance: PlayService? = null


        // 화면에서 재생 상태가 바뀔 때마다 부른다
        fun sync(ctx: Context, title: String, sub: String, playing: Boolean, active: Boolean) {

            val s = instance

            if (s != null) {

                if (active) {

                    s.handler.removeCallbacks(s.quitLater)
                    s.show(title, sub, playing)

                } else {

                    // 바로 끄지 않고 잠깐 기다린다: 곡이 바뀌는 사이에 끊기면 화면이 꺼진 채로는 다시 못 띄운다
                    s.handler.removeCallbacks(s.quitLater)
                    s.handler.postDelayed(s.quitLater, 15000)

                }

                return

            }

            // 처음 재생할 때만 서비스를 띄운다 (사용자가 화면을 보고 누른 때)
            if (active && playing) {

                val i = Intent(ctx, PlayService::class.java)
                    .putExtra("title", title)
                    .putExtra("sub", sub)
                    .putExtra("playing", playing)

                try {

                    ContextCompat.startForegroundService(ctx, i)

                } catch (e: Exception) {

                    Log.w("재생 서비스 시작 실패 : " + e.message)

                }

            }

        }


        fun stopNow() {

            instance?.quit()

        }

    }


    val handler = android.os.Handler(android.os.Looper.getMainLooper())
    val quitLater = Runnable { quit() }

    private lateinit var session: MediaSessionCompat
    private var wake: PowerManager.WakeLock? = null
    private var wifi: WifiManager.WifiLock? = null
    private var noisyOn = false


    // 이어폰을 뽑으면 (소리가 스피커로 터지기 전에) 일시정지
    private val noisy = object : BroadcastReceiver() {

        override fun onReceive(c: Context, i: Intent) {

            if (i.action == AudioManager.ACTION_AUDIO_BECOMING_NOISY) {

                key("pause")

            }

        }

    }


    override fun onBind(intent: Intent?): IBinder? = null


    override fun onCreate() {

        super.onCreate()
        instance = this

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {

            val ch = NotificationChannel(CHANNEL, "음악 재생", NotificationManager.IMPORTANCE_LOW)

            ch.setShowBadge(false)
            getSystemService(NotificationManager::class.java).createNotificationChannel(ch)

        }

        session = MediaSessionCompat(this, "cocoNut")
        session.setCallback(object : MediaSessionCompat.Callback() {

            override fun onPlay() = key("play")
            override fun onPause() = key("pause")
            override fun onStop() = key("stop")
            override fun onSkipToNext() = key("next")
            override fun onSkipToPrevious() = key("prev")

        })
        session.isActive = true

        val pm = getSystemService(Context.POWER_SERVICE) as PowerManager

        wake = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "cocoNut:play")

        val wm = applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager

        @Suppress("DEPRECATION")
        wifi = wm.createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "cocoNut:play")

    }


    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {

        val k = intent?.getStringExtra("key")

        if (intent?.action == ACT_KEY && k != null) {

            // 알림창 버튼
            key(k)

        } else {

            show(intent?.getStringExtra("title") ?: "cocoNut MP3", intent?.getStringExtra("sub") ?: "", intent?.getBooleanExtra("playing", true) ?: true)

        }

        return START_NOT_STICKY

    }


    private fun key(k: String) {

        MainActivity.current?.bridge?.emit("media:key", k)

    }


    private fun action(icon: Int, label: String, k: String, req: Int): NotificationCompat.Action {

        val i = Intent(this, PlayService::class.java).setAction(ACT_KEY).putExtra("key", k)
        val pi = PendingIntent.getService(this, req, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

        return NotificationCompat.Action(icon, label, pi)

    }


    fun show(title: String, sub: String, playing: Boolean) {

        val st = PlaybackStateCompat.Builder()
            .setActions(PlaybackStateCompat.ACTION_PLAY or PlaybackStateCompat.ACTION_PAUSE or PlaybackStateCompat.ACTION_PLAY_PAUSE or
                PlaybackStateCompat.ACTION_SKIP_TO_NEXT or PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS or PlaybackStateCompat.ACTION_STOP)
            .setState(if (playing) PlaybackStateCompat.STATE_PLAYING else PlaybackStateCompat.STATE_PAUSED, PlaybackStateCompat.PLAYBACK_POSITION_UNKNOWN, 1f)
            .build()

        session.setPlaybackState(st)
        session.setMetadata(MediaMetadataCompat.Builder()
            .putString(MediaMetadataCompat.METADATA_KEY_TITLE, title)
            .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, sub)
            .build())

        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

        val n: Notification = NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_note)
            .setContentTitle(title)
            .setContentText(sub)
            .setContentIntent(open)
            .setOngoing(playing)
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .addAction(action(android.R.drawable.ic_media_previous, "이전", "prev", 1))
            .addAction(if (playing) action(android.R.drawable.ic_media_pause, "일시정지", "pause", 2) else action(android.R.drawable.ic_media_play, "재생", "play", 3))
            .addAction(action(android.R.drawable.ic_media_next, "다음", "next", 4))
            .setStyle(MediaStyle().setMediaSession(session.sessionToken).setShowActionsInCompactView(0, 1, 2))
            .build()

        val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK else 0

        ServiceCompat.startForeground(this, NOTE_ID, n, type)

        // 재생 중에만 휴대폰 · 와이파이가 잠들지 않게
        if (playing) {

            if (wake?.isHeld == false) {

                wake?.acquire(6 * 60 * 60 * 1000L)

            }

            if (wifi?.isHeld == false) {

                wifi?.acquire()

            }

            if (!noisyOn) {

                ContextCompat.registerReceiver(this, noisy, IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY), ContextCompat.RECEIVER_NOT_EXPORTED)
                noisyOn = true

            }

        } else {

            releaseLocks()

        }

    }


    private fun releaseLocks() {

        if (wake?.isHeld == true) {

            wake?.release()

        }

        if (wifi?.isHeld == true) {

            wifi?.release()

        }

        if (noisyOn) {

            unregisterReceiver(noisy)
            noisyOn = false

        }

    }


    fun quit() {

        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        stopSelf()

    }


    override fun onDestroy() {

        handler.removeCallbacks(quitLater)
        releaseLocks()
        session.isActive = false
        session.release()
        instance = null
        super.onDestroy()

    }

}
