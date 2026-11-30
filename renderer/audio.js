// 오디오 엔진: 재생, 10밴드 EQ, 볼륨, VU 미터(L/R), 스펙트럼, 라디오 잡음

window.AudioEngine = class AudioEngine {

    constructor() {

        this.FREQS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
        this.ctx = null;
        this.el = new Audio();
        this.el.crossOrigin = 'anonymous';
        this.el.preload = 'auto';
        this.gains = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
        this.eqOn = true;
        this.volume = 0.65;
        this.levelL = 0;
        this.levelR = 0;

    }


    // AudioContext 는 처음 소리를 낼 때 만든다
    init() {

        if (this.ctx) {

            return;

        }

        const ctx = new AudioContext();

        this.ctx = ctx;
        this.src = ctx.createMediaElementSource(this.el);
        this.input = ctx.createGain();
        this.src.connect(this.input);

        // 10밴드 EQ: 양 끝은 쉘빙, 가운데는 피킹
        this.filters = this.FREQS.map((f, i) => {

            const b = ctx.createBiquadFilter();

            if (i === 0) {

                b.type = 'lowshelf';

            } else if (i === this.FREQS.length - 1) {

                b.type = 'highshelf';

            } else {

                b.type = 'peaking';
                b.Q.value = 1.4;

            }

            b.frequency.value = f;
            b.gain.value = 0;

            return b;

        });

        let node = this.input;

        for (const b of this.filters) {

            node.connect(b);
            node = b;

        }

        this.master = ctx.createGain();
        this.master.gain.value = this.volume;
        node.connect(this.master);
        this.master.connect(ctx.destination);

        // 스펙트럼 분석
        this.spec = ctx.createAnalyser();
        this.spec.fftSize = 2048;
        this.spec.smoothingTimeConstant = 0.75;
        this.master.connect(this.spec);
        this.specData = new Uint8Array(this.spec.frequencyBinCount);

        // VU 미터: 좌우 채널 분리
        const split = ctx.createChannelSplitter(2);

        this.anL = ctx.createAnalyser();
        this.anR = ctx.createAnalyser();
        this.anL.fftSize = 1024;
        this.anR.fftSize = 1024;
        this.master.connect(split);
        split.connect(this.anL, 0);
        split.connect(this.anR, 1);
        this.bufL = new Float32Array(this.anL.fftSize);
        this.bufR = new Float32Array(this.anR.fftSize);

        // 라디오 잡음 (화이트 노이즈를 대역 필터로 다듬음)
        const len = ctx.sampleRate * 2;
        const buf = ctx.createBuffer(2, len, ctx.sampleRate);

        for (let ch = 0; ch < 2; ch++) {

            const d = buf.getChannelData(ch);

            for (let i = 0; i < len; i++) {

                d[i] = Math.random() * 2 - 1;

            }

        }

        this.noise = ctx.createBufferSource();
        this.noise.buffer = buf;
        this.noise.loop = true;

        const bp = ctx.createBiquadFilter();

        bp.type = 'bandpass';
        bp.frequency.value = 2500;
        bp.Q.value = 0.6;
        this.noiseGain = ctx.createGain();
        this.noiseGain.gain.value = 0;
        this.noise.connect(bp);
        bp.connect(this.noiseGain);
        this.noiseGain.connect(this.input);
        this.noise.start();

        this.applyEq();

    }


    resume() {

        this.init();

        if (this.ctx.state === 'suspended') {

            this.ctx.resume();

        }

    }


    async play(url) {

        this.resume();

        if (url && this.el.src !== url) {

            this.el.src = url;

        }

        try {

            await this.el.play();

            return true;

        } catch (e) {

            return false;

        }

    }


    pause() {

        this.el.pause();

    }


    stop() {

        this.el.pause();

        if (this.el.src) {

            this.el.currentTime = 0;

        }

    }


    seek(sec) {

        if (isFinite(this.el.duration)) {

            this.el.currentTime = Math.max(0, Math.min(this.el.duration - 0.1, sec));

        }

    }


    setNoise(amount) {

        if (!this.ctx) {

            return;

        }

        this.noiseGain.gain.setTargetAtTime(amount * 0.18, this.ctx.currentTime, 0.05);

    }


    setVolume(v) {

        this.volume = v;

        if (this.master) {

            this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.03);

        }

    }


    setEq(gains, on) {

        this.gains = gains.slice();
        this.eqOn = on;
        this.applyEq();

    }


    applyEq() {

        if (!this.filters) {

            return;

        }

        this.filters.forEach((b, i) => {

            b.gain.value = this.eqOn ? this.gains[i] : 0;

        });

    }


    // 녹음용: 스피커로 나가는 소리(볼륨, EQ 적용 후)를 그대로 받는 스트림
    recordStream() {

        if (!this.ctx) {

            return null;

        }

        if (!this.recDest) {

            this.recDest = this.ctx.createMediaStreamDestination();
            this.master.connect(this.recDest);

        }

        return this.recDest.stream;

    }


    // 녹음 (안드로이드): 지금 나오는 소리를 16비트 그대로 1초마다 fn(base64) 로 넘긴다
    // 돌려주는 함수를 부르면 남은 소리를 넘기고 멈춘다
    recordPcm(fn) {

        if (!this.ctx) {

            return null;

        }

        const ctx = this.ctx;
        const node = ctx.createScriptProcessor(4096, 2, 2);
        const mute = ctx.createGain();
        let parts = [];
        let size = 0;

        mute.gain.value = 0;

        const flush = () => {

            if (size === 0) {

                return;

            }

            const all = new Int16Array(size);
            let p = 0;

            for (const a of parts) {

                all.set(a, p);
                p += a.length;

            }

            parts = [];
            size = 0;

            // 바이트 → base64 (조금씩 나눠서)
            const bytes = new Uint8Array(all.buffer);
            let bin = '';

            for (let i = 0; i < bytes.length; i += 32768) {

                bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));

            }

            fn(btoa(bin));

        };

        node.onaudioprocess = (e) => {

            const L = e.inputBuffer.getChannelData(0);
            const R = e.inputBuffer.numberOfChannels > 1 ? e.inputBuffer.getChannelData(1) : L;
            const out = new Int16Array(L.length * 2);

            for (let i = 0; i < L.length; i++) {

                out[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767;
                out[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767;

            }

            parts.push(out);
            size += out.length;

            if (size >= ctx.sampleRate * 2) {

                flush();

            }

        };

        this.master.connect(node);
        node.connect(mute);
        mute.connect(ctx.destination);

        return () => {

            flush();
            node.onaudioprocess = null;

            try {

                this.master.disconnect(node);
                node.disconnect();
                mute.disconnect();

            } catch (e) {

                // 이미 끊긴 경우

            }

        };

    }


    // VU 레벨 (0~1), 바늘이 실제 계기처럼 천천히 내려오게 한다
    levels() {

        if (!this.ctx) {

            return [0, 0];

        }

        const rms = (an, buf) => {

            an.getFloatTimeDomainData(buf);

            let s = 0;

            for (let i = 0; i < buf.length; i++) {

                s += buf[i] * buf[i];

            }

            return Math.sqrt(s / buf.length);

        };

        const toLevel = (r) => {

            const db = 20 * Math.log10(r + 1e-6);

            // -30dB ~ +3dB 를 바늘 0~1 로
            return Math.max(0, Math.min(1, (db + 30) / 33));

        };

        const l = toLevel(rms(this.anL, this.bufL));
        const r = toLevel(rms(this.anR, this.bufR));

        this.levelL = l > this.levelL ? this.levelL + (l - this.levelL) * 0.5 : this.levelL + (l - this.levelL) * 0.12;
        this.levelR = r > this.levelR ? this.levelR + (r - this.levelR) * 0.5 : this.levelR + (r - this.levelR) * 0.12;

        return [this.levelL, this.levelR];

    }


    // 스펙트럼: 막대 개수만큼 로그 간격으로 묶어서 0~1 로 돌려준다
    spectrum(count) {

        const out = new Array(count).fill(0);

        if (!this.ctx) {

            return out;

        }

        this.spec.getByteFrequencyData(this.specData);

        const nyq = this.ctx.sampleRate / 2;
        const bins = this.specData.length;
        const lo = Math.log10(40);
        const hi = Math.log10(16000);

        for (let i = 0; i < count; i++) {

            const f0 = Math.pow(10, lo + (hi - lo) * i / count);
            const f1 = Math.pow(10, lo + (hi - lo) * (i + 1) / count);
            const b0 = Math.max(0, Math.floor(f0 / nyq * bins));
            const b1 = Math.min(bins - 1, Math.max(b0 + 1, Math.ceil(f1 / nyq * bins)));
            let m = 0;

            for (let b = b0; b < b1; b++) {

                if (this.specData[b] > m) {

                    m = this.specData[b];

                }

            }

            out[i] = m / 255;

        }

        return out;

    }

};
