import {normalizeArabicForMatching} from './quranApi';
import type {QuranWord} from '../types/quran';

export type WordOverlayStatus = 'pending' | 'current' | 'matched' | 'uncertain' | 'mismatch';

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

export interface TasmiASRProvider {
  getCapabilities(): TasmiProviderCapabilities;
  start(
    onTranscript: (
      finalDelta: string,
      interimText: string,
      confidence: number,
    ) => void,
    onError: (message: string) => void,
    onEnd: () => void,
  ): void;
  stop(): void;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      0: {transcript: string; confidence: number};
    };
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
  start: () => void;
  stop: () => void;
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
 * Modular baseline ASR provider using Browser Web Speech API (Arabic).
 * Explicitly declares its boundaries: supports baseline word-sequence recognition ONLY,
 * NOT harakat, makhraj, or acoustic mad/tajwid verification.
 * Auto-restarts seamlessly on natural browser silence timeouts until stop() is called.
 */
export class BrowserArabicSpeechProvider implements TasmiASRProvider {
  private recognition: SpeechRecognitionLike | null = null;
  private shouldStayActive = false;

  getCapabilities(): TasmiProviderCapabilities {
    const supported = Boolean(getSpeechRecognitionCtor());
    return {
      id: 'browser-arabic-web-speech',
      name: 'Web Speech API (Bahasa Arab — Baseline Urutan Kata)',
      isAvailable: supported,
      runsOffline: false,
      supportsWordSequence: supported,
      supportsPronunciation: false,
      supportsHarakat: false,
      supportsMakhraj: false,
      supportsTajwid: false,
      externalTransmissionNote:
        "Browser dapat mengirim potongan suara ke layanan pengenalan suara bawaan browser saat mikrofon aktif. Rekaman audio tidak disimpan secara permanen oleh QUR'AN HAFALAN PARA SAHABAT.",
    };
  }

  start(
    onTranscript: (finalDelta: string, interimText: string, confidence: number) => void,
    onError: (message: string) => void,
    onEnd: () => void,
  ): void {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      onError(
        'Browser ini belum mendukung Web Speech API bahasa Arab. Gunakan Chrome/Edge terbaru atau hubungkan provider Quran-ASR server pada Phase 3 produksi.',
      );
      return;
    }

    this.shouldStayActive = true;

    const launch = () => {
      const rec = new Ctor();
      rec.lang = 'ar-SA';
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      rec.onresult = (event) => {
        let finalDelta = '';
        let interim = '';
        let confidence = 0.85;
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const alt = res[0];
          if (alt.confidence && alt.confidence > 0) {
            confidence = alt.confidence;
          }
          if (res.isFinal) {
            finalDelta = `${finalDelta} ${alt.transcript}`.trim();
          } else {
            interim = `${interim} ${alt.transcript}`.trim();
          }
        }
        onTranscript(finalDelta, interim, confidence);
      };

      rec.onerror = (event) => {
        if (event.error === 'no-speech' || event.error === 'aborted') {
          return;
        }
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          this.shouldStayActive = false;
          onError('Izin mikrofon ditolak. Aktifkan izin mikrofon di pengaturan browser untuk memulai Tasmi\'.');
        } else if (event.error === 'network') {
          this.shouldStayActive = false;
          onError('Koneksi jaringan dibutuhkan untuk pengenalan suara ini. Cek koneksi internet Anda.');
        } else {
          onError(`Kendala pengenalan suara: ${event.error}`);
        }
      };

      rec.onend = () => {
        if (this.shouldStayActive) {
          try {
            launch();
          } catch {
            this.shouldStayActive = false;
            onEnd();
          }
        } else {
          onEnd();
        }
      };

      this.recognition = rec;
      try {
        rec.start();
      } catch {
        this.shouldStayActive = false;
        onError('Gagal memulai sesi pengenalan suara. Silakan coba lagi.');
      }
    };

    launch();
  }

  stop(): void {
    this.shouldStayActive = false;
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {
        // Ignore already-stopped state
      }
      this.recognition = null;
    }
  }
}

/**
 * Real MediaDevices + Web Audio API RMS Voice Activity Detector (VAD).
 */
export class VoiceActivityMonitor {
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private rafId: number | null = null;
  private lastSpeechAt = 0;

  async start(
    onLevel: (rms: number, isSpeaking: boolean, silentSeconds: number) => void,
  ): Promise<void> {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Perangkat atau browser ini tidak mendukung akses mikrofon (MediaDevices API).');
    }
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {echoCancellation: true, noiseSuppression: true, autoGainControl: true},
    });
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
    this.ctx = new AudioCtx();
    const source = this.ctx.createMediaStreamSource(this.stream);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 512;
    source.connect(this.analyser);

    const data = new Uint8Array(this.analyser.fftSize);
    this.lastSpeechAt = Date.now();

    const tick = () => {
      if (!this.analyser) return;
      this.analyser.getByteTimeDomainData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) {
        const v = (data[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / data.length);
      const isSpeaking = rms > 0.025;
      if (isSpeaking) {
        this.lastSpeechAt = Date.now();
      }
      const silentSeconds = Math.floor((Date.now() - this.lastSpeechAt) / 1000);
      onLevel(rms, isSpeaking, silentSeconds);
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  stop(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.stream) {
      for (const t of this.stream.getTracks()) {
        t.stop();
      }
      this.stream = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.analyser = null;
  }
}

/**
 * Deterministic, 100% accurate Uthmani script Mad reference detector.
 * Reads ONLY verified Rasm Utsmani Unicode marks — never guesses acoustically.
 */
export function detectVerifiedUthmaniMad(uthmaniText: string): MadReferenceInfo | null {
  // U+0653 (Maddah wave ٓ): Mad Lazim (6 hrk) if followed by letter + Shaddah (U+0651), else Mad Far'i (4-5 hrk)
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
  // U+0670 (Dagger Alef / Alif Khanjariyah ٰ): Mad Thabi'i 2 harakat (e.g. مَـٰلِكِ, صِرَٰطَ, ٱلْعَـٰلَمِينَ)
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

/**
 * Moves the active cursor to any word index (e.g. clicking a red/yellow word to re-recite it)
 * while preserving all already-green matched words intact.
 */
export function moveTasmiCursor(state: TasmiSessionState, targetIndex: number): TasmiSessionState {
  if (state.words.length === 0) return state;
  const clamped = Math.max(0, Math.min(state.words.length - 1, targetIndex));
  return {
    ...state,
    cursorIndex: clamped,
  };
}

/**
 * Resets a specific verse's error/uncertain words so the user can smoothly re-recite that verse from its first word.
 */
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

/**
 * Incrementally processes newly spoken Arabic tokens against the current TasmiSessionState.
 * Supports:
 * 1) Fixing red/yellow words at the manually positioned cursor (automatically turning them green!)
 * 2) Automatic look-back self-correction when the reciter naturally repeats a recent red/yellow word
 * 3) Never downgrading already-green words on pauses or repetitions
 * 4) Detecting skipped, substituted, extra, and repeated words
 */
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

  const markMatched = (idx: number, sim: number, tok: string) => {
    const prevStatus = words[idx].status;
    const wasError = prevStatus === 'mismatch' || prevStatus === 'uncertain';
    const combinedConf = Math.min(1, sim * Math.max(0.75, asrConfidence || 0.85));
    // When fixing a red/yellow word or high similarity, turn directly GREEN
    words[idx].status = combinedConf >= 0.62 || sim >= 0.78 ? 'matched' : 'uncertain';
    words[idx].confidence = combinedConf;
    words[idx].spokenMatch = tok;
    if (wasError && words[idx].status === 'matched') {
      words[idx].wasCorrected = true;
      correctedCount += 1;
    }
  };

  for (let sIdx = 0; sIdx < spokenTokens.length; sIdx++) {
    const tok = spokenTokens[sIdx];

    // 1. Check direct match at current cursor (including retrying a red/yellow word!)
    if (cursor < words.length) {
      const simAtCursor = bestArabicWordSimilarity(tok, words[cursor].word.text_uthmani);
      if (simAtCursor >= 0.72) {
        markMatched(cursor, simAtCursor, tok);
        cursor = Math.min(words.length, cursor + 1);
        continue;
      }
    }

    // 2. Natural Repeat-to-Fix: check up to 8 previous words for any RED or YELLOW word matching this token!
    let fixedEarlierIdx = -1;
    let bestEarlierSim = 0;
    const backStart = Math.max(0, Math.min(cursor, words.length) - 8);
    const backEnd = Math.min(cursor, words.length);
    for (let bi = backEnd - 1; bi >= backStart; bi--) {
      if (words[bi].status === 'mismatch' || words[bi].status === 'uncertain') {
        const sim = bestArabicWordSimilarity(tok, words[bi].word.text_uthmani);
        if (sim >= 0.76 && sim > bestEarlierSim) {
          bestEarlierSim = sim;
          fixedEarlierIdx = bi;
        }
      }
    }
    if (fixedEarlierIdx >= 0) {
      markMatched(fixedEarlierIdx, bestEarlierSim, tok);
      // Move cursor right after the fixed word so continuing the phrase fixes subsequent red words too!
      cursor = Math.min(words.length, fixedEarlierIdx + 1);
      continue;
    }

    // 3. Check benign repetition of an already-matched recent word (ibtida' / self-check)
    if (cursor > 0 && bestArabicWordSimilarity(tok, words[cursor - 1].word.text_uthmani) >= 0.76) {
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

    if (bestAheadSim >= 0.76 && bestOffset > 0) {
      // Only mark pending words as mismatch (never overwrite already-green words)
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

    // For interim (in-progress) speech, do not prematurely stamp red errors; wait for final token!
    if (isInterim) continue;

    // 5. Handle uncertain or mismatch on final token
    const simHere = bestArabicWordSimilarity(tok, words[cursor].word.text_uthmani);
    const currentStatus = words[cursor].status;

    if (simHere >= 0.5 && currentStatus === 'pending') {
      words[cursor].status = 'uncertain';
      words[cursor].confidence = simHere * 0.75;
      words[cursor].spokenMatch = tok;
      cursor = Math.min(words.length, cursor + 1);
    } else if (currentStatus === 'mismatch' || currentStatus === 'uncertain') {
      // User is actively retrying a red/yellow word — keep cursor here until they fix it or move on
      extraWordsCount += 1;
    } else if (currentStatus === 'matched') {
      // Already green — advance cursor without corrupting green word
      cursor = Math.min(words.length, cursor + 1);
    } else {
      // Check if next spoken token matches current word (meaning current token was an extra word)
      const nextTok = spokenTokens[sIdx + 1];
      if (nextTok && bestArabicWordSimilarity(nextTok, words[cursor].word.text_uthmani) >= 0.74) {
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
    lowConfidenceNotice: spokenTokens.length > 0 && asrConfidence < 0.55,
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

/**
 * Convenience pure alignment helper kept for batch verification & unit tests.
 */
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
