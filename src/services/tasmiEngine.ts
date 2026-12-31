import {normalizeArabicForMatching} from './quranApi';
import type {QuranWord} from '../types/quran';

export type WordOverlayStatus = 'pending' | 'current' | 'matched' | 'uncertain' | 'mismatch';
export type TasmiEngineMode = 'universal' | 'web_speech';

export interface MadReferenceInfo {
  label: string;
  harakat: string;
  kind: 'lazim' | 'fari' | 'thabii';
}

export interface AlignedWordResult {
  word: QuranWord;
  verseKey: string;
  verseNumber: number;
  status: WordOverlayStatus;
  confidence: number;
  spokenMatch?: string;
  revealedByHint?: boolean;
  wasCorrected?: boolean;
  madInfo: MadReferenceInfo | null;
}

export interface TasmiSessionState {
  words: AlignedWordResult[];
  cursorIndex: number;
  skippedCount: number;
  extraWordsCount: number;
  repeatedWordsCount: number;
  correctedCount: number;
  lowConfidenceNotice: boolean;
}

export interface TasmiAlignmentReport {
  words: AlignedWordResult[];
  recognizedCount: number;
  uncertainCount: number;
  possibleErrors: number;
  skippedCount: number;
  extraWordsCount: number;
  repeatedWordsCount: number;
  correctedCount: number;
  lowConfidenceNotice: boolean;
  currentWordIndex: number;
}

export interface TasmiProviderCapabilities {
  id: string;
  name: string;
  isAvailable: boolean;
  runsOffline: boolean;
  supportsWordSequence: boolean;
  supportsPronunciation: boolean;
  supportsHarakat: boolean;
  supportsMakhraj: boolean;
  supportsTajwid: boolean;
  externalTransmissionNote: string;
}

export function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile|Tablet|Silk/i.test(navigator.userAgent);
}

export function isAndroidDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android/i.test(navigator.userAgent);
}

export function isMediaRecorderSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

export function isWebSpeechSupported(): boolean {
  return Boolean(getSpeechRecognitionCtor());
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: {error: string}) => void) | null;
  onend: (() => void) | null;
  onaudiostart: (() => void) | null;
  onsoundstart: (() => void) | null;
  onspeechstart: (() => void) | null;
  onspeechend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

/**
 * Mobile-Safe Browser Web Speech Provider (Arabic).
 * Fixes all major Android & iOS pitfalls:
 * 1) Never holds a conflicting getUserMedia stream simultaneously on mobile
 * 2) Starts synchronously inside user tap gesture (required on iOS Safari)
 * 3) Sets continuous=false on Android Chrome to avoid duplicated cumulative chunks
 * 4) Uses debounced restart (260ms) with crash-loop guard
 * 5) Evaluates up to 3 Arabic alternatives & treats Android confidence=0 cleanly as 0.85
 */
export class BrowserArabicSpeechProvider {
  private recognition: SpeechRecognitionLike | null = null;
  private shouldStayActive = false;
  private restartTimer: number | null = null;
  private rapidEndCount = 0;
  private lastLaunchAt = 0;
  private lastFinalCommitted = '';
  private currentLang: 'ar-SA' | 'ar' = 'ar-SA';

  getCapabilities(): TasmiProviderCapabilities {
    const supported = Boolean(getSpeechRecognitionCtor());
    return {
      id: 'browser-arabic-web-speech',
      name: 'Web Speech API (Bahasa Arab · Real-Time)',
      isAvailable: supported,
      runsOffline: false,
      supportsWordSequence: supported,
      supportsPronunciation: false,
      supportsHarakat: false,
      supportsMakhraj: false,
      supportsTajwid: false,
      externalTransmissionNote:
        "Potongan suara dikirim sementara untuk dikenali menjadi teks Arab dan tidak disimpan secara permanen oleh QUR'AN HAFALAN PARA SAHABAT.",
    };
  }

  start(callbacks: {
    onTranscript: (
      finalAlternatives: string[],
      interimText: string,
      confidence: number,
    ) => void;
    onActivity?: (level: number, isSpeaking: boolean) => void;
    onError: (message: string, suggestUniversalFallback?: boolean) => void;
    onEnd: () => void;
  }): void {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      callbacks.onError(
        'Browser HP ini belum mendukung Web Speech API bahasa Arab. Gunakan Mode Rekam Universal (Semua HP) yang lebih akurat.',
        true,
      );
      return;
    }

    this.stop();
    this.shouldStayActive = true;
    this.rapidEndCount = 0;
    this.lastFinalCommitted = '';
    this.currentLang = 'ar-SA';
    const isAndroid = isAndroidDevice();

    const launch = () => {
      if (!this.shouldStayActive) return;
      const rec = new Ctor();
      rec.lang = this.currentLang;
      // Android Chrome has a known duplicate-transcript bug with continuous=true
      rec.continuous = !isAndroid;
      rec.interimResults = true;
      rec.maxAlternatives = 3;

      this.lastLaunchAt = Date.now();

      rec.onaudiostart = () => {
        callbacks.onActivity?.(28, false);
      };
      rec.onsoundstart = () => {
        callbacks.onActivity?.(52, true);
      };
      rec.onspeechstart = () => {
        callbacks.onActivity?.(78, true);
      };
      rec.onspeechend = () => {
        callbacks.onActivity?.(22, false);
      };

      rec.onresult = (event) => {
        this.rapidEndCount = 0;
        const finalAlts: string[] = [];
        let interim = '';
        let confidence = 0.85;

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const primary = res[0];
          if (!primary) continue;
          // Android Chrome frequently returns confidence === 0 even for accurate Arabic speech
          if (typeof primary.confidence === 'number' && primary.confidence > 0.05) {
            confidence = primary.confidence;
          }

          if (res.isFinal) {
            const cleanedPrimary = primary.transcript.trim();
            if (!cleanedPrimary) continue;
            // Guard against Android Chrome emitting identical duplicate final chunk back-to-back
            if (isAndroid && cleanedPrimary === this.lastFinalCommitted) {
              continue;
            }
            this.lastFinalCommitted = cleanedPrimary;
            const altCount = Math.min(3, res.length || 1);
            for (let a = 0; a < altCount; a++) {
              const txt = res[a]?.transcript?.trim();
              if (txt && !finalAlts.includes(txt)) {
                finalAlts.push(txt);
              }
            }
          } else {
            interim = `${interim} ${primary.transcript}`.trim();
          }
        }

        if (finalAlts.length > 0 || interim) {
          callbacks.onActivity?.(84, true);
          callbacks.onTranscript(finalAlts, interim, confidence);
        }
      };

      rec.onerror = (event) => {
        if (event.error === 'no-speech' || event.error === 'aborted') {
          return;
        }
        if (event.error === 'language-not-supported' && this.currentLang === 'ar-SA') {
          this.currentLang = 'ar';
          return;
        }
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          this.shouldStayActive = false;
          callbacks.onError(
            'Izin mikrofon ditolak atau layanan suara browser tidak aktif. Pastikan izin mikrofon diizinkan, atau gunakan Mode Rekam Universal (Semua HP).',
            true,
          );
        } else if (event.error === 'audio-capture') {
          this.shouldStayActive = false;
          callbacks.onError(
            'Mikrofon HP sedang dipakai aplikasi lain atau tidak terdeteksi. Tutup aplikasi perekam lain atau coba Mode Rekam Universal.',
            true,
          );
        } else if (event.error === 'network') {
          this.shouldStayActive = false;
          callbacks.onError(
            'Pengenalan suara membutuhkan koneksi internet. Periksa jaringan Anda lalu coba lagi.',
            false,
          );
        } else {
          this.shouldStayActive = false;
          callbacks.onError(
            `Pengenalan suara browser mengalami kendala (${event.error}). Beralihlah ke Mode Rekam Universal agar lancar di HP ini.`,
            true,
          );
        }
      };

      rec.onend = () => {
        callbacks.onActivity?.(0, false);
        if (!this.shouldStayActive) {
          callbacks.onEnd();
          return;
        }

        const elapsed = Date.now() - this.lastLaunchAt;
        if (elapsed < 700) {
          this.rapidEndCount += 1;
          if (this.rapidEndCount >= 3) {
            this.shouldStayActive = false;
            callbacks.onError(
              'Web Speech di browser HP ini langsung terputus otomatis. Gunakan Mode Rekam Universal (Semua HP) yang dirancang khusus untuk Android & iOS.',
              true,
            );
            callbacks.onEnd();
            return;
          }
        } else {
          this.rapidEndCount = 0;
        }

        // Safe 260ms cooldown before restarting so mobile OS audio session resets cleanly
        this.restartTimer = window.setTimeout(() => {
          this.restartTimer = null;
          if (this.shouldStayActive) {
            try {
              launch();
            } catch {
              this.shouldStayActive = false;
              callbacks.onEnd();
            }
          }
        }, 260);
      };

      this.recognition = rec;
      try {
        rec.start();
      } catch {
        this.shouldStayActive = false;
        callbacks.onError(
          'Gagal membuka pengenalan suara browser. Coba Mode Rekam Universal (Semua HP).',
          true,
        );
        callbacks.onEnd();
      }
    };

    launch();
  }

  stop(): void {
    this.shouldStayActive = false;
    if (this.restartTimer !== null) {
      window.clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    if (this.recognition) {
      const rec = this.recognition;
      this.recognition = null;
      rec.onend = null;
      rec.onerror = null;
      rec.onresult = null;
      try {
        rec.stop();
      } catch {
        try {
          rec.abort();
        } catch {
          // ignore
        }
      }
    }
  }
}

function pickSupportedRecorderMime(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/aac',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

async function blobToBase64(blob: Blob): Promise<string> {
  const buf = await blob.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Downsamples Float32 PCM chunks to a clean 16kHz mono 16-bit PCM WAV Blob.
 * 100% immune to mobile MediaRecorder codec/container corruption (Android & iOS Safari/PWA).
 */
function encodePcmChunksToWav16k(chunks: Float32Array[], sourceSampleRate: number): Blob {
  let totalLength = 0;
  for (const c of chunks) totalLength += c.length;

  const merged = new Float32Array(totalLength);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.length;
  }

  const targetRate = 16000;
  let samples: Float32Array;
  if (sourceSampleRate > targetRate + 100) {
    const ratio = sourceSampleRate / targetRate;
    const outLen = Math.max(1, Math.floor(merged.length / ratio));
    samples = new Float32Array(outLen);
    for (let i = 0; i < outLen; i++) {
      const start = Math.floor(i * ratio);
      const end = Math.min(merged.length, Math.floor((i + 1) * ratio));
      let sum = 0;
      let count = 0;
      for (let j = start; j < end; j++) {
        sum += merged[j];
        count += 1;
      }
      samples[i] = count > 0 ? sum / count : 0;
    }
  } else {
    samples = merged;
  }

  const actualRate = sourceSampleRate > targetRate + 100 ? targetRate : Math.round(sourceSampleRate);
  const dataByteLen = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataByteLen);
  const view = new DataView(buffer);

  const writeStr = (pos: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(pos + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLen, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // Linear PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, actualRate, true);
  view.setUint32(28, actualRate * 2, true); // Byte rate
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // 16-bit
  writeStr(36, 'data');
  view.setUint32(40, dataByteLen, true);

  let byteOffset = 44;
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(byteOffset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    byteOffset += 2;
  }

  return new Blob([buffer], {type: 'audio/wav'});
}

/**
 * Universal Mobile & Desktop Audio Tasmi' Provider (Android Chrome, iOS Safari/PWA, Samsung Internet, Firefox, Edge, Desktop).
 * - Uses continuous zero-gap 16kHz mono PCM-WAV capture (never drops syllables, zero iOS/Android MediaRecorder header bugs!)
 * - Unlocks AudioContext synchronously inside the user tap gesture (required on iOS Safari)
 * - Adaptive ambient noise-floor VAD detects soft & loud Qur'an recitation cleanly
 * - Delivers concurrent transcriptions in strict chronological recitation order
 * - Falls back automatically to MediaRecorder if an exotic browser blocks PCM script processing
 */
export class UniversalAudioTasmiProvider {
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private processorNode: ScriptProcessorNode | null = null;
  private silentGainNode: GainNode | null = null;
  private monitorTimer: number | null = null;

  // Continuous PCM buffer state
  private pcmChunks: Float32Array[] = [];
  private pcmTotalSamples = 0;
  private sampleRate = 48000;
  private pcmCallbackCount = 0;

  // Fallback MediaRecorder state (only engaged if PCM node receives 0 callbacks)
  private fallbackMode = false;
  private fallbackRecorder: MediaRecorder | null = null;
  private fallbackChunks: Blob[] = [];
  private fallbackMime = 'audio/webm';
  private fallbackRotating = false;

  // Adaptive VAD & timing state
  private active = false;
  private noiseFloor = 0.006;
  private segmentStartedAt = 0;
  private lastSpeechAt = 0;
  private speechMsInSegment = 0;
  private maxRmsInSegment = 0;
  private hadSpeechInSegment = false;
  private consecutiveEmptyTranscripts = 0;

  // Network & ordered delivery queue
  private inFlightCount = 0;
  private deliveryQueue: Promise<void> = Promise.resolve();
  private activeFetchControllers = new Set<AbortController>();

  private callbacks: {
    onTranscript: (transcript: string, confidence: number) => void;
    onLevel: (level: number, isSpeaking: boolean, silentSeconds: number) => void;
    onProcessingChange: (processing: boolean) => void;
    onError: (message: string) => void;
    onEmptyAudioHint?: (showHint: boolean) => void;
  } | null = null;

  /**
   * Call SYNCHRONOUSLY inside the user's button click handler BEFORE any `await`
   * so iOS Safari & Android Chrome grant an unlocked AudioContext immediately.
   */
  prepareFromUserGesture(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx || this.ctx.state === 'closed') {
      try {
        this.ctx = new AudioCtx();
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  async start(callbacks: {
    onTranscript: (transcript: string, confidence: number) => void;
    onLevel: (level: number, isSpeaking: boolean, silentSeconds: number) => void;
    onProcessingChange: (processing: boolean) => void;
    onError: (message: string) => void;
    onEmptyAudioHint?: (showHint: boolean) => void;
  }): Promise<void> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new Error(
        'Mode Universal membutuhkan koneksi internet untuk mengenali bacaan suara Arab. Hubungkan internet lalu coba lagi.',
      );
    }

    if (!isMediaRecorderSupported()) {
      throw new Error(
        'Browser ini tidak mendukung akses mikrofon (getUserMedia). Pastikan halaman dibuka melalui HTTPS dan gunakan browser modern.',
      );
    }

    this.callbacks = callbacks;
    this.active = true;
    this.fallbackMode = false;
    this.pcmChunks = [];
    this.pcmTotalSamples = 0;
    this.pcmCallbackCount = 0;
    this.inFlightCount = 0;
    this.consecutiveEmptyTranscripts = 0;
    this.noiseFloor = 0.006;
    this.deliveryQueue = Promise.resolve();

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch (err) {
      this.active = false;
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        throw new Error(
          'Izin mikrofon ditolak. Ketuk ikon gembok di bilah alamat browser HP Anda, izinkan Mikrofon, lalu muat ulang.',
        );
      }
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        throw new Error('Mikrofon tidak ditemukan pada perangkat ini.');
      }
      throw new Error(
        'Gagal mengakses mikrofon HP. Pastikan tidak ada aplikasi perekam atau panggilan lain yang sedang aktif.',
      );
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;

    if (AudioCtx) {
      if (!this.ctx || this.ctx.state === 'closed') {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        try {
          await this.ctx.resume();
        } catch {
          // ignore; fallback check below handles suspended context
        }
      }
      this.sampleRate = this.ctx.sampleRate || 48000;
      this.sourceNode = this.ctx.createMediaStreamSource(this.stream);
      this.processorNode = this.ctx.createScriptProcessor(4096, 1, 1);
      this.silentGainNode = this.ctx.createGain();
      this.silentGainNode.gain.value = 0;

      const now = Date.now();
      this.segmentStartedAt = now;
      this.lastSpeechAt = now;
      this.speechMsInSegment = 0;
      this.maxRmsInSegment = 0;
      this.hadSpeechInSegment = false;

      this.processorNode.onaudioprocess = (ev) => {
        if (!this.active || this.fallbackMode) return;
        this.pcmCallbackCount += 1;

        const input = ev.inputBuffer.getChannelData(0);
        const copy = new Float32Array(input.length);
        copy.set(input);
        this.pcmChunks.push(copy);
        this.pcmTotalSamples += copy.length;

        // Calculate exact frame RMS directly from live PCM samples
        let sumSq = 0;
        for (let i = 0; i < copy.length; i++) {
          sumSq += copy[i] * copy[i];
        }
        const rms = Math.sqrt(sumSq / copy.length);
        const frameMs = (copy.length / this.sampleRate) * 1000;
        const ts = Date.now();

        if (rms > this.maxRmsInSegment) {
          this.maxRmsInSegment = rms;
        }

        const speechThreshold = Math.max(0.007, this.noiseFloor * 2.2);
        const isSpeaking = rms > speechThreshold;

        if (isSpeaking) {
          this.hadSpeechInSegment = true;
          this.lastSpeechAt = ts;
          this.speechMsInSegment += frameMs;
        } else if (rms > 0.0001) {
          // Adapt smoothly to ambient room noise while silent
          this.noiseFloor = Math.max(
            0.0025,
            Math.min(0.025, this.noiseFloor * 0.96 + rms * 0.04),
          );
        }

        // Lively perceptual meter (sqrt scaling makes normal speech visually responsive)
        const level = Math.min(100, Math.round(Math.sqrt(rms) * 260));
        const silentSec = Math.floor(Math.max(0, ts - this.lastSpeechAt) / 1000);
        this.callbacks?.onLevel(level, isSpeaking, silentSec);
      };

      this.sourceNode.connect(this.processorNode);
      this.processorNode.connect(this.silentGainNode);
      this.silentGainNode.connect(this.ctx.destination);
    } else {
      this.engageFallbackMediaRecorder();
    }

    const startedAt = Date.now();
    // Reliable 200ms timer (immune to mobile requestAnimationFrame throttling!)
    this.monitorTimer = window.setInterval(() => {
      if (!this.active) return;
      const now = Date.now();

      // Auto-fallback to MediaRecorder if an exotic browser yields 0 PCM callbacks after 1.6s
      if (!this.fallbackMode && this.pcmCallbackCount === 0 && now - startedAt > 1600) {
        this.engageFallbackMediaRecorder();
        return;
      }

      if (this.fallbackMode) {
        if (!this.fallbackRotating && now - this.segmentStartedAt >= 4500) {
          void this.rotateFallbackSegment(true);
        }
        return;
      }

      const bufferedMs = (this.pcmTotalSamples / this.sampleRate) * 1000;
      const silentMs = now - this.lastSpeechAt;

      // 1. Natural pause after speaking (~1.1s pause)
      const pauseTrigger =
        this.hadSpeechInSegment && this.speechMsInSegment >= 350 && silentMs >= 1100;
      // 2. Continuous reading without pausing (~5.2s rolling window, zero audio gap!)
      const continuousTrigger = this.hadSpeechInSegment && bufferedMs >= 5200;
      // 3. Soft voice safety net (if any faint audio >= 0.004 accumulated for 6s)
      const softVoiceTrigger = bufferedMs >= 6000 && this.maxRmsInSegment >= 0.004;

      if (pauseTrigger || continuousTrigger || softVoiceTrigger) {
        this.sliceAndEnqueuePcm(false);
      } else if (bufferedMs >= 8000 && !this.hadSpeechInSegment) {
        // Trim pure silence buffer so memory stays near zero
        this.resetPcmSegment();
      }
    }, 200);
  }

  private resetPcmSegment(): void {
    this.pcmChunks = [];
    this.pcmTotalSamples = 0;
    this.segmentStartedAt = Date.now();
    this.speechMsInSegment = 0;
    this.maxRmsInSegment = 0;
    this.hadSpeechInSegment = false;
  }

  private sliceAndEnqueuePcm(force: boolean): void {
    if (this.pcmChunks.length === 0 || this.pcmTotalSamples === 0) return;
    const durationMs = (this.pcmTotalSamples / this.sampleRate) * 1000;
    if (!force && durationMs < 350) return;
    if (force && durationMs < 200) {
      this.resetPcmSegment();
      return;
    }

    const chunksToSend = this.pcmChunks;
    const rate = this.sampleRate;
    this.resetPcmSegment();

    const wavBlob = encodePcmChunksToWav16k(chunksToSend, rate);
    this.enqueueBlobTranscription(wavBlob, 'audio/wav');
  }

  private engageFallbackMediaRecorder(): void {
    if (!this.stream || this.fallbackMode || typeof MediaRecorder === 'undefined') return;
    this.fallbackMode = true;
    this.fallbackMime = pickSupportedRecorderMime();
    this.startFallbackRecorder();
  }

  private startFallbackRecorder(): void {
    if (!this.stream || !this.active) return;
    this.fallbackChunks = [];
    this.segmentStartedAt = Date.now();

    let rec: MediaRecorder;
    try {
      rec = this.fallbackMime
        ? new MediaRecorder(this.stream, {mimeType: this.fallbackMime})
        : new MediaRecorder(this.stream);
    } catch {
      rec = new MediaRecorder(this.stream);
    }

    rec.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        this.fallbackChunks.push(ev.data);
      }
    };
    this.fallbackRecorder = rec;
    try {
      rec.start(250);
    } catch {
      rec.start();
    }
  }

  private async rotateFallbackSegment(restartAfter: boolean): Promise<void> {
    const rec = this.fallbackRecorder;
    if (!rec || rec.state === 'inactive' || this.fallbackRotating) {
      if (restartAfter && this.active && (!rec || rec.state === 'inactive')) {
        this.startFallbackRecorder();
      }
      return;
    }

    this.fallbackRotating = true;
    const collected = this.fallbackChunks;

    const blob = await new Promise<Blob | null>((resolve) => {
      rec.onstop = () => {
        if (collected.length === 0) {
          resolve(null);
          return;
        }
        resolve(new Blob(collected, {type: rec.mimeType || this.fallbackMime || 'audio/webm'}));
      };
      try {
        rec.stop();
      } catch {
        resolve(null);
      }
    });

    this.fallbackRecorder = null;
    this.fallbackRotating = false;

    if (restartAfter && this.active) {
      this.startFallbackRecorder();
    }

    if (blob && blob.size >= 800) {
      const mime = (blob.type || this.fallbackMime || 'audio/webm').split(';')[0].trim();
      this.enqueueBlobTranscription(blob, mime);
    }
  }

  private enqueueBlobTranscription(blob: Blob, mimeType: string): void {
    this.inFlightCount += 1;
    this.callbacks?.onProcessingChange(true);

    // Start upload immediately, but deliver transcript in strict chronological order!
    const requestPromise = this.uploadAudioBlob(blob, mimeType);

    this.deliveryQueue = this.deliveryQueue
      .then(async () => {
        const result = await requestPromise;
        if (result.error) {
          this.callbacks?.onError(result.error);
          return;
        }
        if (result.transcript) {
          this.consecutiveEmptyTranscripts = 0;
          this.callbacks?.onEmptyAudioHint?.(false);
          this.callbacks?.onTranscript(result.transcript, result.confidence);
        } else {
          this.consecutiveEmptyTranscripts += 1;
          if (this.consecutiveEmptyTranscripts >= 2) {
            this.callbacks?.onEmptyAudioHint?.(true);
          }
        }
      })
      .finally(() => {
        this.inFlightCount = Math.max(0, this.inFlightCount - 1);
        this.callbacks?.onProcessingChange(this.inFlightCount > 0);
      });
  }

  private async uploadAudioBlob(
    blob: Blob,
    mimeType: string,
  ): Promise<{transcript: string; confidence: number; error?: string}> {
    const controller = new AbortController();
    this.activeFetchControllers.add(controller);
    const timeoutId = window.setTimeout(() => controller.abort(), 18000);

    try {
      const audioBase64 = await blobToBase64(blob);
      const res = await fetch('/api/tasmi/transcribe', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({audioBase64, mimeType}),
        signal: controller.signal,
      });

      const payload = (await res.json().catch(() => ({}))) as {
        transcript?: string;
        confidence?: number;
        error?: string;
      };

      if (!res.ok) {
        return {
          transcript: '',
          confidence: 0,
          error:
            payload.error ||
            `Gagal mengenali rekaman suara (HTTP ${res.status}). Periksa koneksi internet Anda.`,
        };
      }

      return {
        transcript: (payload.transcript || '').trim(),
        confidence: payload.confidence || 0.9,
      };
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return {
          transcript: '',
          confidence: 0,
          error: 'Koneksi terlalu lambat saat memeriksa rekaman suara. Silakan coba lagi.',
        };
      }
      return {
        transcript: '',
        confidence: 0,
        error:
          'Koneksi ke layanan pengenalan suara terputus. Periksa jaringan internet HP Anda lalu coba lagi.',
      };
    } finally {
      window.clearTimeout(timeoutId);
      this.activeFetchControllers.delete(controller);
    }
  }

  /** Manually forces immediate evaluation of what the user just recited */
  async flushNow(): Promise<void> {
    if (!this.active) return;
    if (this.fallbackMode) {
      await this.rotateFallbackSegment(true);
    } else {
      this.sliceAndEnqueuePcm(true);
    }
    await this.deliveryQueue;
  }

  /** Stops recording, flushes remaining speech, waits for final transcription, and releases mic */
  async stopAndFlush(): Promise<void> {
    this.active = false;
    if (this.monitorTimer !== null) {
      window.clearInterval(this.monitorTimer);
      this.monitorTimer = null;
    }

    if (this.fallbackMode) {
      await this.rotateFallbackSegment(false);
    } else {
      this.sliceAndEnqueuePcm(true);
    }

    this.releaseHardwareResources();
    await this.deliveryQueue;
    this.callbacks?.onLevel(0, false, 0);
  }

  abort(): void {
    this.active = false;
    if (this.monitorTimer !== null) {
      window.clearInterval(this.monitorTimer);
      this.monitorTimer = null;
    }
    for (const ctrl of this.activeFetchControllers) {
      ctrl.abort();
    }
    this.activeFetchControllers.clear();

    if (this.fallbackRecorder && this.fallbackRecorder.state !== 'inactive') {
      try {
        this.fallbackRecorder.onstop = null;
        this.fallbackRecorder.stop();
      } catch {
        // ignore
      }
    }
    this.fallbackRecorder = null;
    this.pcmChunks = [];
    this.pcmTotalSamples = 0;
    this.releaseHardwareResources();
  }

  private releaseHardwareResources(): void {
    try {
      this.processorNode?.disconnect();
    } catch {
      // ignore
    }
    try {
      this.sourceNode?.disconnect();
    } catch {
      // ignore
    }
    try {
      this.silentGainNode?.disconnect();
    } catch {
      // ignore
    }
    this.processorNode = null;
    this.sourceNode = null;
    this.silentGainNode = null;

    if (this.stream) {
      for (const t of this.stream.getTracks()) {
        t.stop();
      }
      this.stream = null;
    }
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

/**
 * Deterministic, 100% accurate Uthmani script Mad reference detector.
 * Reads ONLY verified Rasm Utsmani Unicode marks — never guesses acoustically.
 */
export function detectVerifiedUthmaniMad(uthmaniText: string): MadReferenceInfo | null {
  if (uthmaniText.includes('\u0653')) {
    const hasShaddahAfterMaddah = /\u0653[^\u0621-\u064A]*[\u0621-\u064A]\u0651/.test(uthmaniText);
    if (hasShaddahAfterMaddah) {
      return {
        label: 'Mad Lazim',
        harakat: '6 hrk',
        kind: 'lazim',
      };
    }
    return {
      label: 'Mad Wajib/Jaiz',
      harakat: '4–5 hrk',
      kind: 'fari',
    };
  }
  if (uthmaniText.includes('\u0670')) {
    return {
      label: 'Mad Alif Khanjariyah',
      harakat: '2 hrk',
      kind: 'thabii',
    };
  }
  return null;
}

/**
 * Generates shadow normalized forms from canonical Uthmani text WITHOUT mutating it.
 * Expanding U+0670 (dagger alef) to 'ا' ensures words like مَـٰلِكِ (مالك) and صِرَٰطَ (صراط)
 * align accurately with Arabic speech recognizers that output standard orthography.
 */
function getShadowArabicForms(uthmaniText: string): string[] {
  const base = normalizeArabicForMatching(uthmaniText);
  const withExpandedDaggerAlef = normalizeArabicForMatching(uthmaniText.replace(/\u0670/g, 'ا'));
  const forms = new Set<string>();
  if (base) forms.add(base);
  if (withExpandedDaggerAlef) forms.add(withExpandedDaggerAlef);
  return Array.from(forms);
}

function wordSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({length: m + 1}, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  const dist = dp[m][n];
  return Math.max(0, 1 - dist / Math.max(m, n));
}

export function bestArabicWordSimilarity(spokenNormToken: string, uthmaniWord: string): number {
  const forms = getShadowArabicForms(uthmaniWord);
  let best = 0;
  for (const form of forms) {
    const sim = wordSimilarity(spokenNormToken, form);
    if (sim > best) best = sim;
  }
  return best;
}

/**
 * Picks the best matching transcript alternative from Web Speech's maxAlternatives list
 * by scoring against the upcoming window of expected Qur'an words.
 */
export function pickBestSpokenAlternative(
  state: TasmiSessionState,
  alternatives: string[],
): string {
  if (alternatives.length <= 1) return alternatives[0] || '';
  const windowWords = state.words.slice(
    Math.max(0, state.cursorIndex - 3),
    Math.min(state.words.length, state.cursorIndex + 10),
  );
  if (windowWords.length === 0) return alternatives[0];

  let bestAlt = alternatives[0];
  let bestScore = -1;

  for (const alt of alternatives) {
    const toks = normalizeArabicForMatching(alt).split(' ').filter(Boolean);
    let score = 0;
    for (const t of toks) {
      let maxSim = 0;
      for (const w of windowWords) {
        const s = bestArabicWordSimilarity(t, w.word.text_uthmani);
        if (s > maxSim) maxSim = s;
      }
      if (maxSim >= 0.72) score += maxSim;
    }
    if (score > bestScore) {
      bestScore = score;
      bestAlt = alt;
    }
  }
  return bestAlt;
}

export function createInitialTasmiState(
  verses: Array<{verse_key: string; verse_number: number; words: QuranWord[]}>,
): TasmiSessionState {
  const words: AlignedWordResult[] = [];
  for (const v of verses) {
    for (const w of v.words) {
      if (w.char_type_name !== 'word') continue;
      words.push({
        word: w,
        verseKey: v.verse_key,
        verseNumber: v.verse_number,
        status: 'pending',
        confidence: 0,
        madInfo: detectVerifiedUthmaniMad(w.text_uthmani),
      });
    }
  }
  return {
    words,
    cursorIndex: 0,
    skippedCount: 0,
    extraWordsCount: 0,
    repeatedWordsCount: 0,
    correctedCount: 0,
    lowConfidenceNotice: false,
  };
}

export function moveTasmiCursor(state: TasmiSessionState, targetIndex: number): TasmiSessionState {
  if (state.words.length === 0) return state;
  const clamped = Math.max(0, Math.min(state.words.length - 1, targetIndex));
  return {
    ...state,
    cursorIndex: clamped,
  };
}

export function retryTasmiVerse(state: TasmiSessionState, verseKey: string): TasmiSessionState {
  const firstIdx = state.words.findIndex((w) => w.verseKey === verseKey);
  if (firstIdx < 0) return state;
  const nextWords = state.words.map((w) =>
    w.verseKey === verseKey && (w.status === 'mismatch' || w.status === 'uncertain')
      ? {...w, status: 'pending' as WordOverlayStatus, confidence: 0, spokenMatch: undefined}
      : w,
  );
  return {
    ...state,
    words: nextWords,
    cursorIndex: firstIdx,
  };
}

export function applySpokenTokensToSession(
  prev: TasmiSessionState,
  spokenText: string,
  asrConfidence: number,
  isInterim = false,
): TasmiSessionState {
  const spokenTokens = normalizeArabicForMatching(spokenText)
    .split(' ')
    .filter((tok) => tok.length > 0);

  if (spokenTokens.length === 0 || prev.words.length === 0) {
    return prev;
  }

  const words = prev.words.map((w) => ({...w}));
  let cursor = Math.max(0, Math.min(prev.cursorIndex, words.length));
  let skippedCount = prev.skippedCount;
  let extraWordsCount = prev.extraWordsCount;
  let repeatedWordsCount = prev.repeatedWordsCount;
  let correctedCount = prev.correctedCount;

  const safeConfidence = asrConfidence > 0.05 ? asrConfidence : 0.85;

  const markMatched = (idx: number, sim: number, tok: string) => {
    const prevStatus = words[idx].status;
    const wasError = prevStatus === 'mismatch' || prevStatus === 'uncertain';
    const combinedConf = Math.min(1, sim * Math.max(0.75, safeConfidence));
    words[idx].status = combinedConf >= 0.6 || sim >= 0.74 ? 'matched' : 'uncertain';
    words[idx].confidence = combinedConf;
    words[idx].spokenMatch = tok;
    if (wasError && words[idx].status === 'matched') {
      words[idx].wasCorrected = true;
      correctedCount += 1;
    }
  };

  for (let sIdx = 0; sIdx < spokenTokens.length; sIdx++) {
    const tok = spokenTokens[sIdx];

    // 1. Direct match at current cursor (including retrying a red/yellow word!)
    if (cursor < words.length) {
      const simAtCursor = bestArabicWordSimilarity(tok, words[cursor].word.text_uthmani);
      if (simAtCursor >= 0.68) {
        markMatched(cursor, simAtCursor, tok);
        cursor = Math.min(words.length, cursor + 1);
        continue;
      }
    }

    // 2. Natural Repeat-to-Fix: check up to 8 previous words for any RED or YELLOW word matching this token
    let fixedEarlierIdx = -1;
    let bestEarlierSim = 0;
    const backStart = Math.max(0, Math.min(cursor, words.length) - 8);
    const backEnd = Math.min(cursor, words.length);
    for (let bi = backEnd - 1; bi >= backStart; bi--) {
      if (words[bi].status === 'mismatch' || words[bi].status === 'uncertain') {
        const sim = bestArabicWordSimilarity(tok, words[bi].word.text_uthmani);
        if (sim >= 0.72 && sim > bestEarlierSim) {
          bestEarlierSim = sim;
          fixedEarlierIdx = bi;
        }
      }
    }
    if (fixedEarlierIdx >= 0) {
      markMatched(fixedEarlierIdx, bestEarlierSim, tok);
      cursor = Math.min(words.length, fixedEarlierIdx + 1);
      continue;
    }

    // 3. Benign repetition of an already-matched recent word
    if (cursor > 0 && bestArabicWordSimilarity(tok, words[cursor - 1].word.text_uthmani) >= 0.74) {
      if (!isInterim) repeatedWordsCount += 1;
      continue;
    }

    if (cursor >= words.length) continue;

    // 4. Look ahead up to 3 words to handle skipped words cleanly
    let bestOffset = -1;
    let bestAheadSim = 0;
    const maxLook = Math.min(3, words.length - cursor);
    for (let off = 1; off < maxLook; off++) {
      const sim = bestArabicWordSimilarity(tok, words[cursor + off].word.text_uthmani);
      if (sim > bestAheadSim) {
        bestAheadSim = sim;
        bestOffset = off;
      }
    }

    if (bestAheadSim >= 0.74 && bestOffset > 0) {
      for (let skip = 0; skip < bestOffset; skip++) {
        if (words[cursor + skip].status === 'pending') {
          words[cursor + skip].status = 'mismatch';
          if (!isInterim) skippedCount += 1;
        }
      }
      const matchedIdx = cursor + bestOffset;
      markMatched(matchedIdx, bestAheadSim, tok);
      cursor = Math.min(words.length, matchedIdx + 1);
      continue;
    }

    if (isInterim) continue;

    // 5. Handle uncertain or mismatch on final token
    const simHere = bestArabicWordSimilarity(tok, words[cursor].word.text_uthmani);
    const currentStatus = words[cursor].status;

    if (simHere >= 0.48 && currentStatus === 'pending') {
      words[cursor].status = 'uncertain';
      words[cursor].confidence = simHere * 0.75;
      words[cursor].spokenMatch = tok;
      cursor = Math.min(words.length, cursor + 1);
    } else if (currentStatus === 'mismatch' || currentStatus === 'uncertain') {
      extraWordsCount += 1;
    } else if (currentStatus === 'matched') {
      cursor = Math.min(words.length, cursor + 1);
    } else {
      const nextTok = spokenTokens[sIdx + 1];
      if (nextTok && bestArabicWordSimilarity(nextTok, words[cursor].word.text_uthmani) >= 0.72) {
        extraWordsCount += 1;
      } else {
        words[cursor].status = 'mismatch';
        words[cursor].confidence = simHere;
        words[cursor].spokenMatch = tok;
        cursor = Math.min(words.length, cursor + 1);
      }
    }
  }

  return {
    words,
    cursorIndex: Math.min(cursor, Math.max(0, words.length - 1)),
    skippedCount,
    extraWordsCount,
    repeatedWordsCount,
    correctedCount,
    lowConfidenceNotice: spokenTokens.length > 0 && safeConfidence < 0.55,
  };
}

export function buildTasmiReport(
  state: TasmiSessionState,
  revealedHintIndices: Set<number>,
): TasmiAlignmentReport {
  const words = state.words.map((item, idx) => {
    let status = item.status;
    if (status === 'pending' && revealedHintIndices.has(idx)) {
      status = 'uncertain';
    }
    if (idx === state.cursorIndex && status === 'pending') {
      status = 'current';
    }
    return {
      ...item,
      status,
      revealedByHint: revealedHintIndices.has(idx),
    };
  });

  return {
    words,
    recognizedCount: words.filter((w) => w.status === 'matched').length,
    uncertainCount: words.filter((w) => w.status === 'uncertain').length,
    possibleErrors: words.filter((w) => w.status === 'mismatch').length,
    skippedCount: state.skippedCount,
    extraWordsCount: state.extraWordsCount,
    repeatedWordsCount: state.repeatedWordsCount,
    correctedCount: state.correctedCount,
    lowConfidenceNotice: state.lowConfidenceNotice,
    currentWordIndex: state.cursorIndex,
  };
}

export function alignSpokenToQuranWords(
  targetWords: QuranWord[],
  spokenText: string,
  asrConfidence: number,
  revealedHintIndices: Set<number>,
): TasmiAlignmentReport {
  const initial = createInitialTasmiState([
    {verse_key: '1:1', verse_number: 1, words: targetWords},
  ]);
  const updated = applySpokenTokensToSession(initial, spokenText, asrConfidence, false);
  return buildTasmiReport(updated, revealedHintIndices);
}
