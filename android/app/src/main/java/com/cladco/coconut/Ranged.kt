package com.cladco.coconut

import java.io.FilterInputStream
import java.io.InputStream

// 화면(WebView)에 넘겨 주는 "중간부터 읽기(Range)" 소리 통로
//
// 안드로이드 화면 엔진은 Range 요청이 오면
//   1) available() 을 파일 전체 길이로 보고
//   2) 받은 통로를 요청한 시작 위치만큼 skip() 한 뒤 읽는다.
// 앱은 이미 시작 위치부터 소리를 넘겨 주므로, 앞부분(pre)은 건너뛴 척만 한다.
// (화면 엔진이 건너뛰지 않는 경우에도 그대로 맞게 동작한다)

class Ranged(s: InputStream, private var pre: Long, private var left: Long, private val onClose: (() -> Unit)? = null) : FilterInputStream(s) {

    override fun available(): Int {

        if (left < 0) {

            return Int.MAX_VALUE

        }

        return minOf(pre + left, Int.MAX_VALUE.toLong()).toInt()

    }


    override fun skip(n: Long): Long {

        if (n <= 0) {

            return 0

        }

        // 앞부분은 건너뛴 척만
        if (pre > 0) {

            val k = minOf(n, pre)

            pre -= k

            return k

        }

        val k = super.skip(n)

        if (k > 0 && left > 0) {

            left = maxOf(0L, left - k)

        }

        return k

    }


    override fun read(): Int {

        val one = ByteArray(1)

        return if (read(one, 0, 1) < 0) -1 else (one[0].toInt() and 0xFF)

    }


    override fun read(b: ByteArray, off: Int, n: Int): Int {

        if (left == 0L) {

            return -1

        }

        // 건너뛰지 않고 바로 읽으면 앞부분은 없던 것으로
        pre = 0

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

            onClose?.invoke()

        }

    }

}
