import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  HelpCircle,
  Loader2,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Save,
  Send,
  ShieldAlert,
  Smartphone,
  Volume2,
  Zap,
} from 'lucide-react';
import {toArabicIndicDigits} from '../data/i18n';
import {CURATED_MUTASYABIHAT} from '../data/mutasyabihat';
import {db} from '../db/sakitaDb';
import {
  getSurahById,
  getVerseByKey,
  getVersesByChapter,
  SURAHS,
} from '../services/quranApi';
import {getTodayISO} from '../services/spacedRepetition';
import {
  applySpokenTokensToSession,
  BrowserArabicSpeechProvider,
  buildTasmiReport,
  createInitialTasmiState,
  isMediaRecorderSupported,
  isMobileDevice,
  isWebSpeechSupported,
  moveTasmiCursor,
  pickBestSpokenAlternative,
  retryTasmiVerse,
  type TasmiAlignmentReport,
  type TasmiEngineMode,
  type TasmiSessionState,
  UniversalAudioTasmiProvider,
} from '../services/tasmiEngine';
import type {QuranWord, UserPreferences, Verse} from '../types/quran';

interface LatihanViewProps {
  prefs: UserPreferences;
  initialMode?: 'quiz' | 'tasmi';
  initialTasmiRange?: {surahId: number; startVerse: number; endVerse: number} | null;
  onPlaySingleVerse: (verse: Verse) => void;
  onPlayVerses: (verses: Verse[]) => void;
}

type QuizGameId =
  | 'sambung_ayat'
  | 'tebak_surah'
  | 'ayat_sebelumnya'
  | 'ayat_berikutnya'
  | 'lengkapi_kata'
  | 'tebak_makna_kata'
  | 'cocokkan_terjemahan'
  | 'tebak_halaman'
  | 'tebak_posisi'
  | 'mutasyabihat';

const QUIZ_GAMES: Array<{id: QuizGameId; title: string; subtitle: string}> = [
  {id: 'sambung_ayat', title: '1. Sambung Ayat', subtitle: 'Tentukan ayat kelanjutan dari ayat yang ditampilkan'},
  {id: 'tebak_surah', title: '2. Tebak Nama Surah', subtitle: 'Kenali nama surah dari teks atau audio ayat'},
  {id: 'ayat_sebelumnya', title: '3. Tebak Ayat Sebelumnya', subtitle: 'Pilih ayat tepat sebelum ayat soal'},
  {id: 'ayat_berikutnya', title: '4. Tebak Ayat Berikutnya', subtitle: 'Lanjutkan urutan ayat secara akurat'},
  {id: 'lengkapi_kata', title: '5. Lengkapi Kata', subtitle: 'Isi satu kata asli yang disembunyikan'},
  {id: 'tebak_makna_kata', title: '6. Tebak Makna Kata', subtitle: 'Pilih arti bahasa Indonesia untuk kata Al-Qur\'an'},
  {id: 'cocokkan_terjemahan', title: '7. Cocokkan Ayat & Terjemahan', subtitle: 'Pasangkan ayat dengan terjemahan Kemenag RI'},
  {id: 'tebak_halaman', title: '8. Tebak Halaman Mushaf', subtitle: 'Tentukan nomor halaman Mushaf Madinah (1–604)'},
  {id: 'tebak_posisi', title: '9. Tebak Posisi Ayat', subtitle: 'Tentukan posisi awal, tengah, atau akhir halaman'},
  {id: 'mutasyabihat', title: '10. Mutasyabihat Al-Qur\'an', subtitle: 'Bandingkan ayat-ayat serupa & uji kelanjutannya'},
];

interface GeneratedQuestion {
  promptLabel: string;
  promptArabic?: string;
  promptSub?: string;
  sourceVerse?: Verse;
  options: Array<{id: string; text: string; isArabic?: boolean}>;
  correctOptionId: string;
  explanation: string;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const LatihanView: React.FC<LatihanViewProps> = ({
  prefs,
  initialMode = 'quiz',
  initialTasmiRange,
  onPlaySingleVerse,
  onPlayVerses,
}) => {
  const [section, setSection] = useState<'quiz' | 'tasmi'>(initialMode);

  // Quiz States
  const [selectedGame, setSelectedGame] = useState<QuizGameId>('sambung_ayat');
  const [scopeSurahId, setScopeSurahId] = useState<number>(1); // 0 = Surah pendek terverifikasi (1, 112, 113, 114)
  const [difficulty, setDifficulty] = useState<'pemula' | 'menengah' | 'lanjutan'>('pemula');
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizError, setQuizError] = useState<string | null>(null);
  const [questions, setQuestions] = useState<GeneratedQuestion[]>([]);
  const [qIdx, setQIdx] = useState(0);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [quizFinished, setQuizFinished] = useState(false);

  // Mutasyabihat Live Verses
  const [mutasyabihatIdx, setMutasyabihatIdx] = useState(0);
  const [mutaData, setMutaData] = useState<{a: Verse; b: Verse; nextA?: Verse; nextB?: Verse} | null>(null);
  const [mutaLoading, setMutaLoading] = useState(false);
  const [mutaQuizChoice, setMutaQuizChoice] = useState<string | null>(null);

  // Tasmi' States (Dual-Engine: Universal Mobile Audio + Conflict-Free Web Speech)
  const webSpeechSupported = useMemo(() => isWebSpeechSupported(), []);
  const mediaRecorderSupported = useMemo(() => isMediaRecorderSupported(), []);
  const isMobile = useMemo(() => isMobileDevice(), []);

  const [tasmiEngineMode, setTasmiEngineMode] = useState<TasmiEngineMode>(() =>
    isMediaRecorderSupported() ? 'universal' : 'web_speech',
  );
  const [tasmiSurahId, setTasmiSurahId] = useState<number>(initialTasmiRange?.surahId || 1);
  const [tasmiStart, setTasmiStart] = useState<number>(initialTasmiRange?.startVerse || 1);
  const [tasmiEnd, setTasmiEnd] = useState<number>(initialTasmiRange?.endVerse || 7);
  const [tasmiVerses, setTasmiVerses] = useState<Verse[]>([]);
  const [tasmiLoading, setTasmiLoading] = useState(false);
  const [tasmiLayout, setTasmiLayout] = useState<'mushaf' | 'per_ayah'>('mushaf');
  const [showMadGuide, setShowMadGuide] = useState(true);
  const [tasmiState, setTasmiState] = useState<TasmiSessionState>(() => createInitialTasmiState([]));
  const [isRecording, setIsRecording] = useState(false);
  const [isStartingMic, setIsStartingMic] = useState(false);
  const [isTranscribingAudio, setIsTranscribingAudio] = useState(false);
  const [isStoppingSession, setIsStoppingSession] = useState(false);
  const [emptyAudioHint, setEmptyAudioHint] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [silentSeconds, setSilentSeconds] = useState(0);
  const [lastSpokenPreview, setLastSpokenPreview] = useState('');
  const [tasmiError, setTasmiError] = useState<string | null>(null);
  const [suggestFallbackToUniversal, setSuggestFallbackToUniversal] = useState(false);
  const [revealedHintIndices, setRevealedHintIndices] = useState<Set<number>>(new Set());
  const [firstLetterHintIdx, setFirstLetterHintIdx] = useState<number | null>(null);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [tasmiStartedAt, setTasmiStartedAt] = useState<number | null>(null);
  const [tasmiSummary, setTasmiSummary] = useState<{
    durationSec: number;
    report: TasmiAlignmentReport;
    saved: boolean;
  } | null>(null);

  const asrProviderRef = useRef<BrowserArabicSpeechProvider>(new BrowserArabicSpeechProvider());
  const universalProviderRef = useRef<UniversalAudioTasmiProvider>(
    new UniversalAudioTasmiProvider(),
  );
  const activeEngineRef = useRef<TasmiEngineMode>(tasmiEngineMode);
  const committedStateRef = useRef<TasmiSessionState>(createInitialTasmiState([]));
  const providerCaps = useMemo(() => asrProviderRef.current.getCapabilities(), []);

  useEffect(() => {
    if (initialMode) setSection(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (initialTasmiRange) {
      setTasmiSurahId(initialTasmiRange.surahId);
      setTasmiStart(initialTasmiRange.startVerse);
      setTasmiEnd(initialTasmiRange.endVerse);
      setSection('tasmi');
    }
  }, [initialTasmiRange]);

  // Load verses for Tasmi'
  useEffect(() => {
    if (section !== 'tasmi') return;
    let active = true;
    setTasmiLoading(true);
    getVersesByChapter(tasmiSurahId, prefs.translationId)
      .then((all) => {
        if (!active) return;
        const s = Math.max(1, Math.min(tasmiStart, tasmiEnd));
        const e = Math.max(tasmiStart, tasmiEnd);
        const filtered = all.filter((v) => v.verse_number >= s && v.verse_number <= e);
        setTasmiVerses(filtered);
        const fresh = createInitialTasmiState(filtered);
        committedStateRef.current = fresh;
        setTasmiState(fresh);
        setRevealedHintIndices(new Set());
        setFirstLetterHintIdx(null);
        setTasmiSummary(null);
      })
      .catch((err) => {
        if (active) setTasmiError(err instanceof Error ? err.message : 'Gagal memuat ayat tasmi\'.');
      })
      .finally(() => {
        if (active) setTasmiLoading(false);
      });
    return () => {
      active = false;
    };
  }, [section, tasmiSurahId, tasmiStart, tasmiEnd, prefs.translationId]);

  // Stop mic cleanly on unmount
  useEffect(() => {
    return () => {
      asrProviderRef.current.stop();
      universalProviderRef.current.abort();
    };
  }, []);

  // Load Mutasyabihat verified pair
  useEffect(() => {
    if (section !== 'quiz' || selectedGame !== 'mutasyabihat') return;
    let active = true;
    const pair = CURATED_MUTASYABIHAT[mutasyabihatIdx];
    setMutaLoading(true);
    setMutaQuizChoice(null);
    const [sA, vA] = pair.verseKeyA.split(':').map(Number);
    const [sB, vB] = pair.verseKeyB.split(':').map(Number);
    Promise.all([
      getVerseByKey(pair.verseKeyA, prefs.translationId),
      getVerseByKey(pair.verseKeyB, prefs.translationId),
      getVerseByKey(`${sA}:${vA + 1}`, prefs.translationId).catch(() => undefined),
      getVerseByKey(`${sB}:${vB + 1}`, prefs.translationId).catch(() => undefined),
    ])
      .then(([a, b, nextA, nextB]) => {
        if (active) setMutaData({a, b, nextA, nextB});
      })
      .catch(() => {
        if (active) setMutaData(null);
      })
      .finally(() => {
        if (active) setMutaLoading(false);
      });
    return () => {
      active = false;
    };
  }, [section, selectedGame, mutasyabihatIdx, prefs.translationId]);

  const buildQuestions = useCallback(async () => {
    if (selectedGame === 'mutasyabihat') return;
    setQuizLoading(true);
    setQuizError(null);
    setQuestions([]);
    setQIdx(0);
    setChosenId(null);
    setScore(0);
    setQuizFinished(false);

    try {
      let pool: Verse[] = [];
      if (scopeSurahId === 0) {
        const sets = await Promise.all([
          getVersesByChapter(1, prefs.translationId),
          getVersesByChapter(112, prefs.translationId),
          getVersesByChapter(113, prefs.translationId),
          getVersesByChapter(114, prefs.translationId),
        ]);
        pool = sets.flat();
      } else {
        pool = await getVersesByChapter(scopeSurahId, prefs.translationId);
      }

      if (pool.length < 4) {
        throw new Error('Cakupan surah memiliki ayat terlalu sedikit untuk membuat 4 pilihan jawaban autentik.');
      }

      const numQuestions = difficulty === 'pemula' ? 5 : difficulty === 'menengah' ? 7 : 10;
      const optionCount = difficulty === 'pemula' ? 3 : 4;
      const generated: GeneratedQuestion[] = [];

      const candidateIndices = shuffle(pool.map((_, i) => i));

      for (const idx of candidateIndices) {
        if (generated.length >= numQuestions) break;
        const v = pool[idx];

        if (selectedGame === 'sambung_ayat' || selectedGame === 'ayat_berikutnya') {
          const nextV = pool.find((x) => x.surahId === v.surahId && x.verse_number === v.verse_number + 1);
          if (!nextV) continue;
          const distractors = shuffle(pool.filter((x) => x.verse_key !== nextV.verse_key && x.verse_key !== v.verse_key))
            .slice(0, optionCount - 1);
          if (distractors.length < optionCount - 1) continue;
          generated.push({
            promptLabel: `QS. ${getSurahById(v.surahId).name_simple} : Ayat ${v.verse_number} — Pilih kelanjutan ayat berikutnya:`,
            promptArabic: v.text_uthmani,
            sourceVerse: v,
            options: shuffle([nextV, ...distractors]).map((o) => ({
              id: o.verse_key,
              text: o.text_uthmani,
              isArabic: true,
            })),
            correctOptionId: nextV.verse_key,
            explanation: `Kelanjutan yang tepat adalah QS. ${getSurahById(nextV.surahId).name_simple} : ${nextV.verse_number}.`,
          });
        } else if (selectedGame === 'ayat_sebelumnya') {
          const prevV = pool.find((x) => x.surahId === v.surahId && x.verse_number === v.verse_number - 1);
          if (!prevV) continue;
          const distractors = shuffle(pool.filter((x) => x.verse_key !== prevV.verse_key && x.verse_key !== v.verse_key))
            .slice(0, optionCount - 1);
          if (distractors.length < optionCount - 1) continue;
          generated.push({
            promptLabel: `Pilih ayat yang berada tepat sebelum ayat berikut (${getSurahById(v.surahId).name_simple}:${v.verse_number}):`,
            promptArabic: v.text_uthmani,
            sourceVerse: v,
            options: shuffle([prevV, ...distractors]).map((o) => ({
              id: o.verse_key,
              text: o.text_uthmani,
              isArabic: true,
            })),
            correctOptionId: prevV.verse_key,
            explanation: `Ayat sebelumnya adalah QS. ${getSurahById(prevV.surahId).name_simple} : ${prevV.verse_number}.`,
          });
        } else if (selectedGame === 'tebak_surah') {
          const correctSurah = getSurahById(v.surahId);
          const wrongSurahs = shuffle(SURAHS.filter((s) => s.id !== correctSurah.id)).slice(0, optionCount - 1);
          generated.push({
            promptLabel: 'Tebak nama surah dari ayat berikut (bisa sambil memutar audio):',
            promptArabic: v.text_uthmani,
            sourceVerse: v,
            options: shuffle([correctSurah, ...wrongSurahs]).map((s) => ({
              id: String(s.id),
              text: `${s.id}. ${s.name_simple} (${s.translated_name_id})`,
            })),
            correctOptionId: String(correctSurah.id),
            explanation: `Ayat tersebut terdapat pada QS. ${correctSurah.name_simple} ayat ${v.verse_number} (Halaman ${v.page_number}).`,
          });
        } else if (selectedGame === 'lengkapi_kata') {
          const realWords = v.words.filter((w) => w.char_type_name === 'word');
          if (realWords.length < 3) continue;
          const hideIdx = Math.floor(realWords.length / 2);
          const targetWord = realWords[hideIdx];
          const maskedText = realWords
            .map((w, wi) => (wi === hideIdx ? ' ـــــــــ ' : w.text_uthmani))
            .join(' ');
          const otherWords = shuffle(
            pool
              .flatMap((pv) => pv.words.filter((w) => w.char_type_name === 'word'))
              .filter((w) => w.text_uthmani !== targetWord.text_uthmani),
          );
          const uniqueDistractors: QuranWord[] = [];
          const seenTxt = new Set<string>([targetWord.text_uthmani]);
          for (const ow of otherWords) {
            if (!seenTxt.has(ow.text_uthmani)) {
              seenTxt.add(ow.text_uthmani);
              uniqueDistractors.push(ow);
              if (uniqueDistractors.length === optionCount - 1) break;
            }
          }
          if (uniqueDistractors.length < optionCount - 1) continue;
          generated.push({
            promptLabel: `Lengkapi kata asli pada QS. ${getSurahById(v.surahId).name_simple} : ${v.verse_number}`,
            promptArabic: maskedText,
            sourceVerse: v,
            options: shuffle([targetWord, ...uniqueDistractors]).map((w) => ({
              id: w.text_uthmani,
              text: w.text_uthmani,
              isArabic: true,
            })),
            correctOptionId: targetWord.text_uthmani,
            explanation: `Kata yang tepat adalah "${targetWord.text_uthmani}" (${targetWord.translation?.text || '-'}).`,
          });
        } else if (selectedGame === 'tebak_makna_kata') {
          const meaningfulWords = v.words.filter(
            (w) => w.char_type_name === 'word' && w.translation?.text && w.translation.text.length > 1,
          );
          if (meaningfulWords.length === 0) continue;
          const targetW = meaningfulWords[Math.floor(Math.random() * meaningfulWords.length)];
          const otherMeanings = shuffle(
            pool
              .flatMap((pv) => pv.words)
              .filter((w) => w.char_type_name === 'word' && w.translation?.text && w.translation.text !== targetW.translation?.text),
          );
          const uniqueChoices: string[] = [];
          const seenM = new Set<string>([targetW.translation!.text!]);
          for (const om of otherMeanings) {
            const txt = om.translation!.text!;
            if (!seenM.has(txt)) {
              seenM.add(txt);
              uniqueChoices.push(txt);
              if (uniqueChoices.length === optionCount - 1) break;
            }
          }
          if (uniqueChoices.length < optionCount - 1) continue;
          generated.push({
            promptLabel: `Apa makna kata berikut (dari QS. ${getSurahById(v.surahId).name_simple}:${v.verse_number})?`,
            promptArabic: targetW.text_uthmani,
            sourceVerse: v,
            options: shuffle([targetW.translation!.text!, ...uniqueChoices]).map((m) => ({
              id: m,
              text: m,
            })),
            correctOptionId: targetW.translation!.text!,
            explanation: `Kata ${targetW.text_uthmani} bermakna "${targetW.translation!.text}".`,
          });
        } else if (selectedGame === 'cocokkan_terjemahan') {
          const trans = v.translations[0]?.text;
          if (!trans) continue;
          const distractors = shuffle(pool.filter((x) => x.verse_key !== v.verse_key && x.translations[0]?.text))
            .slice(0, optionCount - 1);
          if (distractors.length < optionCount - 1) continue;
          generated.push({
            promptLabel: `Pilih terjemahan Kemenag RI yang tepat untuk ayat berikut:`,
            promptArabic: v.text_uthmani,
            sourceVerse: v,
            options: shuffle([v, ...distractors]).map((o) => ({
              id: o.verse_key,
              text: o.translations[0].text,
            })),
            correctOptionId: v.verse_key,
            explanation: `QS. ${getSurahById(v.surahId).name_simple} : ${v.verse_number} — "${trans}"`,
          });
        } else if (selectedGame === 'tebak_halaman') {
          const correctPage = v.page_number;
          const candidatePages = new Set<number>([correctPage]);
          let tries = 0;
          while (candidatePages.size < optionCount && tries < 40) {
            const delta = Math.floor(Math.random() * 15) - 7;
            const p = Math.max(1, Math.min(604, correctPage + delta));
            candidatePages.add(p);
            tries++;
          }
          generated.push({
            promptLabel: `Pada halaman berapa Mushaf Madinah ayat ini berada?`,
            promptArabic: v.text_uthmani,
            promptSub: `QS. ${getSurahById(v.surahId).name_simple} : ${v.verse_number}`,
            sourceVerse: v,
            options: shuffle(Array.from(candidatePages)).map((p) => ({
              id: String(p),
              text: `Halaman ${p}`,
            })),
            correctOptionId: String(correctPage),
            explanation: `Ayat ini berada pada Halaman ${correctPage} Mushaf Madinah (Juz ${v.juz_number}).`,
          });
        } else if (selectedGame === 'tebak_posisi') {
          const firstLine = v.words[0]?.line_number || 1;
          const correctPos = firstLine <= 5 ? 'awal' : firstLine <= 10 ? 'tengah' : 'akhir';
          generated.push({
            promptLabel: `Tentukan posisi ayat berikut pada Halaman ${v.page_number} Mushaf Madinah:`,
            promptArabic: v.text_uthmani,
            promptSub: `QS. ${getSurahById(v.surahId).name_simple} : ${v.verse_number}`,
            sourceVerse: v,
            options: [
              {id: 'awal', text: 'Awal Halaman (Baris 1–5)'},
              {id: 'tengah', text: 'Tengah Halaman (Baris 6–10)'},
              {id: 'akhir', text: 'Akhir Halaman (Baris 11–15)'},
            ],
            correctOptionId: correctPos,
            explanation: `Ayat ini dimulai pada baris ke-${firstLine} di Halaman ${v.page_number} (${correctPos} halaman).`,
          });
        }
      }

      if (generated.length === 0) {
        throw new Error('Tidak cukup ayat pada cakupan ini untuk menyusun soal.');
      }
      setQuestions(generated);
    } catch (e) {
      setQuizError(e instanceof Error ? e.message : 'Gagal menyusun soal kuis.');
    } finally {
      setQuizLoading(false);
    }
  }, [selectedGame, scopeSurahId, difficulty, prefs.translationId]);

  useEffect(() => {
    if (section === 'quiz' && selectedGame !== 'mutasyabihat') {
      void buildQuestions();
    }
  }, [section, selectedGame, scopeSurahId, difficulty, buildQuestions]);

  const handleSelectOption = async (optId: string) => {
    if (chosenId !== null) return;
    setChosenId(optId);
    const current = questions[qIdx];
    const isCorrect = optId === current.correctOptionId;
    if (isCorrect) setScore((s) => s + 1);
  };

  const handleNextQuestion = async () => {
    if (qIdx + 1 < questions.length) {
      setQIdx((i) => i + 1);
      setChosenId(null);
    } else {
      setQuizFinished(true);
      await db.quizAttempts.add({
        gameType: selectedGame,
        scopeLabel: scopeSurahId === 0 ? 'Surah Pendek Offline' : getSurahById(scopeSurahId).name_simple,
        difficulty,
        totalQuestions: questions.length,
        correctCount: score,
        createdAt: Date.now(),
      });
    }
  };

  // Tasmi' aligned report built from stateful self-correcting session
  const tasmiAlignment = useMemo(
    () => buildTasmiReport(tasmiState, revealedHintIndices),
    [tasmiState, revealedHintIndices],
  );

  // Verse groupings with global word indices so every ayah keeps its authentic end medallion (۝١, ۝٢, ...)
  const tasmiVerseGroups = useMemo(() => {
    const groups: Array<{
      verse: Verse;
      wordEntries: Array<{globalIndex: number; item: TasmiAlignmentReport['words'][number]}>;
    }> = [];
    let globalIdx = 0;
    for (const v of tasmiVerses) {
      const count = v.words.filter((w) => w.char_type_name === 'word').length;
      const entries: Array<{globalIndex: number; item: TasmiAlignmentReport['words'][number]}> = [];
      for (let i = 0; i < count; i++) {
        const item = tasmiAlignment.words[globalIdx];
        if (item) entries.push({globalIndex: globalIdx, item});
        globalIdx += 1;
      }
      groups.push({verse: v, wordEntries: entries});
    }
    return groups;
  }, [tasmiVerses, tasmiAlignment.words]);

  const handleMoveCursorTo = useCallback((idx: number) => {
    const moved = moveTasmiCursor(committedStateRef.current, idx);
    committedStateRef.current = moved;
    setTasmiState(moved);
    setFirstLetterHintIdx(null);
  }, []);

  const handleJumpToNextCorrection = useCallback(() => {
    const words = committedStateRef.current.words;
    if (words.length === 0) return;
    const cur = committedStateRef.current.cursorIndex;
    // Search after cursor first, then wrap around from 0
    for (let offset = 1; offset <= words.length; offset++) {
      const idx = (cur + offset) % words.length;
      if (words[idx].status === 'mismatch' || words[idx].status === 'uncertain') {
        handleMoveCursorTo(idx);
        return;
      }
    }
  }, [handleMoveCursorTo]);

  const handleRetryCurrentVerse = useCallback((verseKey?: string) => {
    const targetKey =
      verseKey || committedStateRef.current.words[committedStateRef.current.cursorIndex]?.verseKey;
    if (!targetKey) return;
    const updated = retryTasmiVerse(committedStateRef.current, targetKey);
    committedStateRef.current = updated;
    setTasmiState(updated);
    setFirstLetterHintIdx(null);
  }, []);

  const startTasmiSession = (
    keepExistingProgress = false,
    overrideMode?: TasmiEngineMode,
  ) => {
    if (isStartingMic) return;
    const mode = overrideMode ?? tasmiEngineMode;
    setTasmiError(null);
    setSuggestFallbackToUniversal(false);
    setEmptyAudioHint(false);
    setTasmiSummary(null);
    setLastSpokenPreview('');
    setFirstLetterHintIdx(null);
    setSilentSeconds(0);
    setIsTranscribingAudio(false);

    if (!keepExistingProgress) {
      const fresh = createInitialTasmiState(tasmiVerses);
      committedStateRef.current = fresh;
      setTasmiState(fresh);
      setRevealedHintIndices(new Set());
      setHintsUsed(0);
    }

    activeEngineRef.current = mode;
    if (!tasmiStartedAt || !keepExistingProgress) {
      setTasmiStartedAt(Date.now());
    }

    if (mode === 'web_speech') {
      // Must execute synchronously inside user tap gesture (required on iOS Safari & Android Chrome)
      // and never lock getUserMedia simultaneously.
      setIsRecording(true);
      asrProviderRef.current.start({
        onTranscript: (finalAlts, interimTxt, conf) => {
          if (finalAlts.length > 0) {
            const bestFinal = pickBestSpokenAlternative(committedStateRef.current, finalAlts);
            if (bestFinal) {
              const committed = applySpokenTokensToSession(
                committedStateRef.current,
                bestFinal,
                conf,
                false,
              );
              committedStateRef.current = committed;
              setTasmiState(committed);
              setLastSpokenPreview(bestFinal);
            }
          }
          if (interimTxt) {
            const previewState = applySpokenTokensToSession(
              committedStateRef.current,
              interimTxt,
              conf,
              true,
            );
            setTasmiState(previewState);
            setLastSpokenPreview(interimTxt);
          }
        },
        onActivity: (level) => {
          setMicLevel(level);
        },
        onError: (errMsg, suggestUniversal) => {
          setTasmiError(errMsg);
          setSuggestFallbackToUniversal(Boolean(suggestUniversal && mediaRecorderSupported));
          setIsRecording(false);
          setMicLevel(0);
        },
        onEnd: () => {
          setIsRecording(false);
          setMicLevel(0);
        },
      });
      return;
    }

    // Universal Mobile Mode: unlock AudioContext SYNCHRONOUSLY inside user tap before any await!
    universalProviderRef.current.prepareFromUserGesture();
    setIsStartingMic(true);

    void (async () => {
      try {
        await universalProviderRef.current.start({
          onTranscript: (transcript, conf) => {
            setTasmiError(null);
            setEmptyAudioHint(false);
            const committed = applySpokenTokensToSession(
              committedStateRef.current,
              transcript,
              conf,
              false,
            );
            committedStateRef.current = committed;
            setTasmiState(committed);
            setLastSpokenPreview(transcript);
          },
          onLevel: (level, _speaking, silentSec) => {
            setMicLevel(level);
            setSilentSeconds(silentSec);
          },
          onProcessingChange: (processing) => {
            setIsTranscribingAudio(processing);
          },
          onError: (errMsg) => {
            setTasmiError(errMsg);
          },
          onEmptyAudioHint: (show) => {
            setEmptyAudioHint(show);
          },
        });
        setIsRecording(true);
      } catch (err) {
        universalProviderRef.current.abort();
        setIsRecording(false);
        setMicLevel(0);
        setTasmiError(
          err instanceof Error
            ? err.message
            : 'Izin mikrofon ditolak atau tidak tersedia pada perangkat ini.',
        );
      } finally {
        setIsStartingMic(false);
      }
    })();
  };

  const handleFlushUniversalNow = () => {
    if (!isRecording || activeEngineRef.current !== 'universal') return;
    void universalProviderRef.current.flushNow();
  };

  const stopTasmiSession = async () => {
    if (isStoppingSession) return;
    setIsStoppingSession(true);
    try {
      if (activeEngineRef.current === 'universal') {
        await universalProviderRef.current.stopAndFlush();
      } else {
        asrProviderRef.current.stop();
      }
    } finally {
      setIsRecording(false);
      setIsTranscribingAudio(false);
      setIsStoppingSession(false);
      setMicLevel(0);
      setSilentSeconds(0);
      const finalReport = buildTasmiReport(committedStateRef.current, revealedHintIndices);
      const durationSec = tasmiStartedAt
        ? Math.max(1, Math.round((Date.now() - tasmiStartedAt) / 1000))
        : 0;
      setTasmiSummary({
        durationSec,
        report: finalReport,
        saved: false,
      });
    }
  };

  const applyTasmiHint = (kind: 'first_letter' | 'first_word' | 'next_word' | 'one_verse' | 'audio') => {
    setHintsUsed((h) => h + 1);
    const curIdx = tasmiAlignment.currentWordIndex;

    if (kind === 'first_letter') {
      setFirstLetterHintIdx(curIdx);
    } else if (kind === 'first_word') {
      setRevealedHintIndices((prev) => new Set(prev).add(0));
    } else if (kind === 'next_word') {
      setRevealedHintIndices((prev) => new Set(prev).add(curIdx));
    } else if (kind === 'one_verse') {
      const targetItem = tasmiAlignment.words[curIdx];
      if (!targetItem) return;
      setRevealedHintIndices((prev) => {
        const next = new Set(prev);
        tasmiAlignment.words.forEach((w, idx) => {
          if (w.verseKey === targetItem.verseKey) next.add(idx);
        });
        return next;
      });
    } else if (kind === 'audio') {
      const targetItem = tasmiAlignment.words[curIdx];
      const verse = tasmiVerses.find((v) => v.verse_key === targetItem?.verseKey) || tasmiVerses[0];
      if (verse) onPlaySingleVerse(verse);
    }
  };

  const handleSaveTasmiEvaluation = async () => {
    if (!tasmiSummary || tasmiSummary.saved) return;
    const surah = getSurahById(tasmiSurahId);
    await db.recitationSessions.add({
      surahId: tasmiSurahId,
      surahName: surah.name_simple,
      startVerse: tasmiStart,
      endVerse: tasmiEnd,
      durationSec: tasmiSummary.durationSec,
      completedVerses: tasmiVerses.length,
      recognizedWords: tasmiSummary.report.recognizedCount,
      totalWords: tasmiSummary.report.words.length,
      possibleErrors: tasmiSummary.report.possibleErrors,
      repeatCount: tasmiSummary.report.repeatedWordsCount,
      hintsUsed,
      providerName:
        activeEngineRef.current === 'universal'
          ? 'Mode Rekam Universal (Android & iOS)'
          : providerCaps.name,
      createdAt: Date.now(),
    });
    setTasmiSummary({...tasmiSummary, saved: true});
  };

  const handleAddTasmiToMurajaah = async () => {
    const surah = getSurahById(tasmiSurahId);
    await db.reviewSchedules.add({
      label: `QS. ${surah.name_simple} : ${tasmiStart}–${tasmiEnd} (Pasca Tasmi')`,
      activityType: 'murajaah_qarib',
      surahId: tasmiSurahId,
      startVerse: tasmiStart,
      endVerse: tasmiEnd,
      intervalDays: 1,
      nextReviewDate: getTodayISO(),
      reviewCount: 0,
      easeFactor: 2.3,
      status: 'perlu_penguatan',
    });
  };

  const activeTasmiSurah = getSurahById(tasmiSurahId);
  const currentQ = questions[qIdx];

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 pt-6 pb-28 space-y-6">
      {/* Header & Top Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900 dark:text-stone-100">
            Latihan Hafalan & Tasmi'
          </h1>
          <p className="text-sm text-stone-500 dark:text-stone-400 mt-0.5">
            10 permainan evaluasi berbasis ayat Al-Qur'an autentik dan modul Tasmi' mikrofon.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-stone-200/70 dark:bg-stone-900">
          <button
            type="button"
            onClick={() => setSection('quiz')}
            className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold transition-colors ${
              section === 'quiz'
                ? 'bg-white dark:bg-[#1A2622] text-emerald-900 dark:text-emerald-300 shadow-xs'
                : 'text-stone-600 dark:text-stone-400'
            }`}
          >
            Kuis & Mutasyabihat (10)
          </button>
          <button
            type="button"
            onClick={() => setSection('tasmi')}
            className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
              section === 'tasmi'
                ? 'bg-white dark:bg-[#1A2622] text-emerald-900 dark:text-emerald-300 shadow-xs'
                : 'text-stone-600 dark:text-stone-400'
            }`}
          >
            <Mic className="w-3.5 h-3.5" />
            AI Tasmi' (Beta)
          </button>
        </div>
      </div>

      {/* SECTION A: 10 AUTHENTIC QUR'AN QUIZZES & MUTASYABIHAT */}
      {section === 'quiz' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Game Selector */}
          <aside className="lg:col-span-4 space-y-3">
            <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-4 space-y-3">
              <div className="text-xs font-semibold text-stone-500 dark:text-stone-400">
                Pengaturan Cakupan & Tingkat
              </div>
              <select
                value={scopeSurahId}
                onChange={(e) => setScopeSurahId(Number(e.target.value))}
                aria-label="Cakupan kuis"
                className="w-full min-h-[40px] rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 text-xs"
              >
                <option value={0}>Surah Pendek Offline (Al-Fatihah, Al-Ikhlas–An-Nas)</option>
                {SURAHS.map((s) => (
                  <option key={s.id} value={s.id}>
                    Surah {s.id}. {s.name_simple} ({s.verses_count} ayat)
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-3 gap-1.5">
                {(['pemula', 'menengah', 'lanjutan'] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDifficulty(d)}
                    className={`min-h-[36px] rounded-lg text-xs font-medium capitalize ${
                      difficulty === d
                        ? 'bg-emerald-800 text-white'
                        : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-2 space-y-1">
              {QUIZ_GAMES.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setSelectedGame(g.id)}
                  className={`w-full text-left rounded-xl px-3.5 py-2.5 transition-colors ${
                    selectedGame === g.id
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-300'
                      : 'hover:bg-stone-50 dark:hover:bg-stone-900/50 text-stone-700 dark:text-stone-300'
                  }`}
                >
                  <div className="text-xs font-semibold">{g.title}</div>
                  <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                    {g.subtitle}
                  </div>
                </button>
              ))}
            </div>
          </aside>

          {/* Right Interactive Quiz Stage */}
          <div className="lg:col-span-8">
            {selectedGame === 'mutasyabihat' ? (
              <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 dark:border-stone-800 pb-4">
                  <div>
                    <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">
                      {CURATED_MUTASYABIHAT[mutasyabihatIdx].title}
                    </h2>
                    <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                      Pasangan {mutasyabihatIdx + 1} dari {CURATED_MUTASYABIHAT.length} (Teks Rasm Utsmani asli tanpa diubah)
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setMutasyabihatIdx((i) => (i - 1 + CURATED_MUTASYABIHAT.length) % CURATED_MUTASYABIHAT.length)
                      }
                      className="min-h-[38px] px-3 rounded-lg border border-stone-300 dark:border-stone-700 text-xs"
                    >
                      Sebelumnya
                    </button>
                    <button
                      type="button"
                      onClick={() => setMutasyabihatIdx((i) => (i + 1) % CURATED_MUTASYABIHAT.length)}
                      className="min-h-[38px] px-3 rounded-lg bg-emerald-800 text-white text-xs"
                    >
                      Berikutnya
                    </button>
                  </div>
                </div>

                {mutaLoading ? (
                  <div className="py-12 flex justify-center">
                    <Loader2 className="w-6 h-6 animate-spin text-emerald-700" />
                  </div>
                ) : mutaData ? (
                  <div className="space-y-5">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {[mutaData.a, mutaData.b].map((v, i) => (
                        <div
                          key={v.verse_key}
                          className="mushaf-canvas rounded-xl border border-[#D8CEB8] dark:border-stone-800 p-4 space-y-2"
                        >
                          <div className="flex items-center justify-between text-xs text-stone-500">
                            <span className="font-semibold text-emerald-800 dark:text-emerald-400">
                              Ayat {i === 0 ? 'Pertama' : 'Pembanding'}: QS. {getSurahById(v.surahId).name_simple} :{' '}
                              {v.verse_number}
                            </span>
                            <span>Hal. {v.page_number}</span>
                          </div>
                          <div className="font-quran text-2xl leading-[2.2] text-right">
                            {v.text_uthmani}
                          </div>
                          <p className="text-xs text-stone-600 dark:text-stone-400">
                            {v.translations[0]?.text}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="rounded-xl bg-stone-50 dark:bg-stone-900/60 border border-stone-200 dark:border-stone-800 p-4 space-y-1.5 text-xs">
                      <div className="font-semibold text-emerald-800 dark:text-emerald-400">
                        Perbedaan Lafaz:
                      </div>
                      <p className="text-stone-700 dark:text-stone-300 leading-relaxed">
                        {CURATED_MUTASYABIHAT[mutasyabihatIdx].differenceHighlight}
                      </p>
                    </div>

                    {mutaData.nextA && mutaData.nextB && (
                      <div className="pt-3 border-t border-stone-200 dark:border-stone-800 space-y-3">
                        <div className="text-xs font-semibold text-stone-800 dark:text-stone-200">
                          Latihan Kelanjutan: Manakah ayat setelah QS. {getSurahById(mutaData.a.surahId).name_simple} :{' '}
                          {mutaData.a.verse_number}?
                        </div>
                        <div className="space-y-2">
                          {[mutaData.nextA, mutaData.nextB].map((opt) => {
                            const selected = mutaQuizChoice === opt.verse_key;
                            const isCorrect = opt.verse_key === mutaData.nextA!.verse_key;
                            return (
                              <button
                                key={opt.verse_key}
                                type="button"
                                onClick={() => setMutaQuizChoice(opt.verse_key)}
                                className={`w-full text-right rounded-xl border p-4 font-quran text-xl leading-[2.1] transition-colors ${
                                  mutaQuizChoice
                                    ? isCorrect
                                      ? 'border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50'
                                      : selected
                                        ? 'border-red-500 bg-red-50 dark:bg-red-950/40'
                                        : 'border-stone-200 dark:border-stone-800 opacity-60'
                                    : 'border-stone-200 dark:border-stone-800 hover:border-emerald-700'
                                }`}
                              >
                                {opt.text_uthmani}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-stone-500 py-8 text-center">
                    Hubungkan internet sekali untuk mengunduh pasangan ayat mutasyabihat ini ke penyimpanan lokal.
                  </p>
                )}
              </div>
            ) : quizLoading ? (
              <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] py-20 flex flex-col items-center gap-3 text-stone-500">
                <Loader2 className="w-6 h-6 animate-spin text-emerald-700" />
                <span className="text-xs">Menyusun soal dari teks Al-Qur'an autentik...</span>
              </div>
            ) : quizError ? (
              <div className="rounded-2xl border border-red-200 dark:border-red-900 bg-white dark:bg-[#131C19] p-6 text-center space-y-3">
                <p className="text-sm text-red-700 dark:text-red-300">{quizError}</p>
                <button
                  type="button"
                  onClick={() => setScopeSurahId(0)}
                  className="min-h-[40px] px-4 rounded-xl bg-emerald-800 text-white text-xs font-medium"
                >
                  Gunakan Surah Offline
                </button>
              </div>
            ) : quizFinished ? (
              <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-8 text-center space-y-4">
                <CheckCircle2 className="w-10 h-10 text-emerald-700 dark:text-emerald-400 mx-auto" />
                <h2 className="text-xl font-bold text-stone-900 dark:text-stone-100">
                  Latihan Selesai — Alhamdulillah
                </h2>
                <p className="text-sm text-stone-600 dark:text-stone-400">
                  Anda menjawab benar <strong className="font-mono-num text-emerald-800 dark:text-emerald-400">{score}</strong>{' '}
                  dari <strong className="font-mono-num">{questions.length}</strong> soal.
                </p>
                <p className="text-xs text-stone-500 max-w-md mx-auto">
                  Terus ulangi bagian yang belum lancar dan tetap lakukan murajaah bersama guru Al-Qur'an.
                </p>
                <button
                  type="button"
                  onClick={() => void buildQuestions()}
                  className="min-h-[44px] px-5 rounded-xl bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" />
                  Latihan Putaran Baru
                </button>
              </div>
            ) : currentQ ? (
              <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-6 space-y-5">
                <div className="flex items-center justify-between text-xs text-stone-500 dark:text-stone-400">
                  <span>
                    Soal <strong className="font-mono-num">{qIdx + 1}</strong> / {questions.length}
                  </span>
                  <span>
                    Benar: <strong className="font-mono-num text-emerald-800 dark:text-emerald-400">{score}</strong>
                  </span>
                </div>

                <div className="space-y-3">
                  <div className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                    {currentQ.promptLabel}
                  </div>
                  {currentQ.promptArabic && (
                    <div className="mushaf-canvas rounded-2xl border border-[#D8CEB8] dark:border-stone-800 p-5 text-right space-y-2">
                      <div className="font-quran text-2xl sm:text-3xl leading-[2.25] text-stone-900 dark:text-stone-100">
                        {currentQ.promptArabic}
                      </div>
                      {currentQ.promptSub && (
                        <div className="text-xs text-stone-500 text-left">{currentQ.promptSub}</div>
                      )}
                    </div>
                  )}
                  {currentQ.sourceVerse && (
                    <button
                      type="button"
                      onClick={() => onPlaySingleVerse(currentQ.sourceVerse!)}
                      className="min-h-[36px] px-3 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-medium inline-flex items-center gap-1.5 text-stone-700 dark:text-stone-300"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                      Dengarkan Audio Ayat Soal
                    </button>
                  )}
                </div>

                <div className="space-y-2.5">
                  {currentQ.options.map((opt) => {
                    const isSelected = chosenId === opt.id;
                    const isCorrect = opt.id === currentQ.correctOptionId;
                    let cls =
                      'border-stone-200 dark:border-stone-800 hover:border-emerald-700 bg-white dark:bg-stone-900/40';
                    if (chosenId !== null) {
                      if (isCorrect) {
                        cls = 'border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-950 dark:text-emerald-100';
                      } else if (isSelected) {
                        cls = 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200';
                      } else {
                        cls = 'border-stone-200 dark:border-stone-800 opacity-55';
                      }
                    }

                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={chosenId !== null}
                        onClick={() => void handleSelectOption(opt.id)}
                        className={`w-full rounded-xl border p-4 transition-colors ${
                          opt.isArabic ? 'font-quran text-2xl text-right leading-[2.1]' : 'text-sm text-left'
                        } ${cls}`}
                      >
                        {opt.text}
                      </button>
                    );
                  })}
                </div>

                {chosenId !== null && (
                  <div className="pt-4 border-t border-stone-200 dark:border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="text-xs text-stone-700 dark:text-stone-300">
                      <strong>{chosenId === currentQ.correctOptionId ? 'Tepat.' : 'Perlu murajaah.'}</strong>{' '}
                      {currentQ.explanation}
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleNextQuestion()}
                      className="min-h-[42px] px-5 rounded-xl bg-emerald-800 text-white text-xs font-semibold shrink-0"
                    >
                      {qIdx + 1 < questions.length ? 'Soal Berikutnya →' : 'Lihat Ringkasan'}
                    </button>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* SECTION B: AI TASMI' MICROPHONE ENGINE (SELF-CORRECTING CURSOR + PER-AYAH MARKERS + HONEST MAD GUIDE) */}
      {section === 'tasmi' && (() => {
        const activeWordItem = tasmiAlignment.words[tasmiAlignment.currentWordIndex];
        const redOrYellowCount = tasmiAlignment.possibleErrors + tasmiAlignment.uncertainCount;
        const hasProgress =
          tasmiAlignment.recognizedCount > 0 ||
          tasmiAlignment.possibleErrors > 0 ||
          tasmiAlignment.uncertainCount > 0;

        const renderWordButton = (
          item: TasmiAlignmentReport['words'][number],
          idx: number,
        ) => {
          const isCursorHere = idx === tasmiAlignment.currentWordIndex;
          const isRevealed =
            item.status === 'matched' ||
            item.status === 'uncertain' ||
            item.status === 'mismatch' ||
            Boolean(tasmiSummary);

          const overlayClass =
            item.status === 'matched'
              ? 'bg-emerald-100/90 dark:bg-emerald-950/70 text-emerald-950 dark:text-emerald-200 ring-1 ring-emerald-500/40'
              : item.status === 'mismatch'
                ? 'bg-red-100/90 dark:bg-red-950/70 text-red-950 dark:text-red-200 ring-1 ring-red-500/60'
                : item.status === 'uncertain'
                  ? 'bg-amber-100/90 dark:bg-amber-950/70 text-amber-950 dark:text-amber-200 ring-1 ring-amber-500/60'
                  : isCursorHere
                    ? 'bg-sky-100/80 dark:bg-sky-950/60 text-transparent'
                    : 'bg-stone-200/70 dark:bg-stone-800/80 text-transparent';

          const cursorHighlight = isCursorHere
            ? 'ring-2 ring-sky-600 dark:ring-sky-400 shadow-xs'
            : 'hover:ring-2 hover:ring-sky-500/50';

          const showFirstLetterOnly = !isRevealed && firstLetterHintIdx === idx;

          return (
            <button
              key={`${item.word.location}-${idx}`}
              type="button"
              onClick={() => handleMoveCursorTo(idx)}
              title={
                item.status === 'mismatch' || item.status === 'uncertain'
                  ? `Ketuk untuk menggeser kursor ke kata ini lalu baca ulang agar warna merah/kuning hilang`
                  : `Geser kursor ke Ayat ${item.verseNumber} kata ke-${item.word.position}`
              }
              className={`inline-flex flex-col items-center rounded-lg px-2 py-0.5 transition-all select-none cursor-pointer ${overlayClass} ${cursorHighlight}`}
            >
              <span>
                {showFirstLetterOnly ? (
                  <span className="text-sky-900 dark:text-sky-200">
                    {item.word.text_uthmani.slice(0, 2)}...
                  </span>
                ) : (
                  item.word.text_uthmani
                )}
              </span>
              {showMadGuide && isRevealed && item.madInfo && (
                <span
                  dir="ltr"
                  className={`font-sans text-[10px] leading-tight font-semibold mt-0.5 ${
                    item.madInfo.kind === 'lazim'
                      ? 'text-purple-800 dark:text-purple-300'
                      : item.madInfo.kind === 'fari'
                        ? 'text-sky-800 dark:text-sky-300'
                        : 'text-emerald-800/80 dark:text-emerald-400/80'
                  }`}
                >
                  {item.madInfo.harakat}
                </span>
              )}
            </button>
          );
        };

        return (
          <div className="space-y-6">
            {/* Transparent Capability, Tajwid/Mad Honesty & Privacy Disclosure */}
            <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-5 space-y-2 text-xs text-stone-600 dark:text-stone-400">
              <div className="flex items-center gap-2 font-semibold text-stone-900 dark:text-stone-100">
                <ShieldAlert className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                <span>Transparansi Pengenalan Suara, Tajwid/Mad & Privasi</span>
              </div>
              <p>
                <strong>Koreksi Otomatis Aktif:</strong> Urutan kata & perbaikan mandiri (ketuk kata merah/kuning atau langsung ulangi bacaannya agar otomatis berubah menjadi hijau).
              </p>
              <p>
                <strong>Tajwid & Panjang-Pendek (Mad):</strong> Koreksi otomatis tajwid/mad via mikrofon <strong>sengaja tidak diaktifkan</strong> karena ASR browser belum dapat mengukur durasi harakat (Tahqiq/Tadwir/Hadr) secara akurat—menghindari tanda salah palsu. Sebagai gantinya, aktifkan <strong>Panduan Mad Rasm Utsmani</strong> (2 hrk / 4–5 hrk / 6 hrk terverifikasi) dan bandingkan langsung dengan audio Murattal atau guru Al-Qur'an.
              </p>
              <p>{providerCaps.externalTransmissionNote}</p>
            </div>

            {/* Target Range Selector & Dual-Engine Mobile Voice Mode */}
            <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-5 space-y-4">
              {/* Dual-Engine Voice Recognition Mode Selector */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-stone-200/80 dark:border-stone-800">
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-stone-800 dark:text-stone-200 flex items-center gap-1.5">
                    <Smartphone className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                    Mesin Pengenal Suara Arab
                  </div>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400">
                    {tasmiEngineMode === 'universal'
                      ? 'Kompatibel di semua HP Android & iOS (otomatis memeriksa bacaan setiap jeda napas ~1,5 detik atau lewat tombol Periksa).'
                      : isMobile
                        ? 'Streaming langsung via browser HP (jika suara tidak masuk di HP ini, beralih ke Mode Universal).'
                        : 'Streaming langsung kata per kata via Web Speech API browser.'}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-stone-100 dark:bg-stone-900 shrink-0">
                  <button
                    type="button"
                    disabled={isRecording || !mediaRecorderSupported}
                    onClick={() => {
                      setTasmiEngineMode('universal');
                      setTasmiError(null);
                      setSuggestFallbackToUniversal(false);
                    }}
                    className={`min-h-[38px] px-3 rounded-lg text-[11px] font-semibold transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50 ${
                      tasmiEngineMode === 'universal'
                        ? 'bg-emerald-800 text-white shadow-xs'
                        : 'text-stone-600 dark:text-stone-300 hover:bg-stone-200/70 dark:hover:bg-stone-800'
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    Universal (Semua HP)
                  </button>
                  <button
                    type="button"
                    disabled={isRecording || !webSpeechSupported}
                    onClick={() => {
                      setTasmiEngineMode('web_speech');
                      setTasmiError(null);
                      setSuggestFallbackToUniversal(false);
                    }}
                    className={`min-h-[38px] px-3 rounded-lg text-[11px] font-semibold transition-colors flex items-center justify-center gap-1.5 disabled:opacity-45 ${
                      tasmiEngineMode === 'web_speech'
                        ? 'bg-emerald-800 text-white shadow-xs'
                        : 'text-stone-600 dark:text-stone-300 hover:bg-stone-200/70 dark:hover:bg-stone-800'
                    }`}
                  >
                    <Zap className="w-3.5 h-3.5" />
                    Web Speech Langsung
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex flex-wrap items-end gap-3">
                  <div>
                    <label className="block text-xs font-medium text-stone-500 mb-1">Surah</label>
                    <select
                      value={tasmiSurahId}
                      disabled={isRecording}
                      onChange={(e) => {
                        const id = Number(e.target.value);
                        setTasmiSurahId(id);
                        setTasmiStart(1);
                        setTasmiEnd(Math.min(7, getSurahById(id).verses_count));
                      }}
                      className="min-h-[42px] rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 text-xs"
                    >
                      {SURAHS.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.id}. {s.name_simple}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-500 mb-1">Ayat Awal</label>
                    <input
                      type="number"
                      min={1}
                      max={activeTasmiSurah.verses_count}
                      disabled={isRecording}
                      value={tasmiStart}
                      onChange={(e) =>
                        setTasmiStart(
                          Math.max(1, Math.min(activeTasmiSurah.verses_count, Number(e.target.value) || 1)),
                        )
                      }
                      className="w-20 min-h-[42px] rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 text-xs font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-500 mb-1">Ayat Akhir</label>
                    <input
                      type="number"
                      min={1}
                      max={activeTasmiSurah.verses_count}
                      disabled={isRecording}
                      value={tasmiEnd}
                      onChange={(e) =>
                        setTasmiEnd(
                          Math.max(1, Math.min(activeTasmiSurah.verses_count, Number(e.target.value) || 1)),
                        )
                      }
                      className="w-20 min-h-[42px] rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 text-xs font-mono-num"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {!isRecording ? (
                    <>
                      {hasProgress && (
                        <button
                          type="button"
                          disabled={isStartingMic}
                          onClick={() => startTasmiSession(true)}
                          className="min-h-[46px] px-4 rounded-xl border border-emerald-700 text-emerald-800 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/40 flex items-center gap-2 disabled:opacity-50"
                        >
                          <Mic className="w-4 h-4" />
                          Lanjut / Perbaiki dari Kursor
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => startTasmiSession(false)}
                        disabled={tasmiLoading || isStartingMic || tasmiAlignment.words.length === 0}
                        className="min-h-[46px] px-5 rounded-xl bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900 flex items-center gap-2 disabled:opacity-50"
                      >
                        {isStartingMic ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Mic className="w-4 h-4" />
                        )}
                        {isStartingMic
                          ? 'Membuka Mikrofon...'
                          : hasProgress
                            ? 'Mulai Ulang dari Awal'
                            : "Aktifkan Mikrofon & Mulai Tasmi'"}
                      </button>
                    </>
                  ) : (
                    <>
                      {activeEngineRef.current === 'universal' && (
                        <button
                          type="button"
                          disabled={isTranscribingAudio || isStoppingSession}
                          onClick={handleFlushUniversalNow}
                          className="min-h-[46px] px-4 rounded-xl bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900 flex items-center gap-2 disabled:opacity-60"
                        >
                          {isTranscribingAudio ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Send className="w-4 h-4" />
                          )}
                          Periksa Bacaan Sekarang
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isStoppingSession}
                        onClick={() => void stopTasmiSession()}
                        className="min-h-[46px] px-5 rounded-xl bg-red-700 text-white text-xs font-semibold hover:bg-red-800 flex items-center gap-2 disabled:opacity-60"
                      >
                        {isStoppingSession ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <MicOff className="w-4 h-4" />
                        )}
                        {isStoppingSession ? 'Menyelesaikan...' : 'Selesai & Evaluasi'}
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Active Mic Telemetry (Shown strictly when live recording) */}
            {isRecording && (
              <div className="rounded-xl border border-emerald-700/60 bg-emerald-50/70 dark:bg-emerald-950/30 px-4 py-3 flex flex-wrap items-center justify-between gap-4 text-xs">
                <div className="flex items-center gap-2.5 font-semibold text-emerald-900 dark:text-emerald-300">
                  <span className="h-2.5 w-2.5 rounded-full bg-red-600 animate-pulse shrink-0" aria-hidden="true" />
                  <span>
                    {isTranscribingAudio
                      ? 'Memeriksa potongan bacaan Arab Anda...'
                      : activeEngineRef.current === 'universal'
                        ? 'Mikrofon Aktif (Mode Universal HP) — Bacalah ayat dengan tenang, beri jeda 1,5 detik atau ketuk "Periksa Bacaan Sekarang"'
                        : 'Mikrofon Aktif — Ketuk kata merah/kuning atau ulangi bacaannya untuk memperbaiki otomatis'}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  {isTranscribingAudio && (
                    <span className="inline-flex items-center gap-1 text-emerald-800 dark:text-emerald-300 font-medium">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Mengenali...
                    </span>
                  )}
                  {lastSpokenPreview && (
                    <span className="font-quran text-base text-stone-700 dark:text-stone-300 max-w-[180px] truncate">
                      {lastSpokenPreview}
                    </span>
                  )}
                  <div className="w-24 h-2 rounded-full bg-stone-200 dark:bg-stone-800 overflow-hidden">
                    <div
                      className="h-full bg-emerald-700 transition-all duration-100"
                      style={{width: `${micLevel}%`}}
                    />
                  </div>
                  {silentSeconds >= 5 && (
                    <span className="text-amber-800 dark:text-amber-300 font-medium">
                      Hening {silentSeconds} dtk
                    </span>
                  )}
                </div>
              </div>
            )}

            {tasmiError && (
              <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-800 dark:text-red-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{tasmiError}</span>
                </div>
                {suggestFallbackToUniversal && tasmiEngineMode === 'web_speech' && mediaRecorderSupported && (
                  <button
                    type="button"
                    onClick={() => {
                      setTasmiEngineMode('universal');
                      startTasmiSession(hasProgress, 'universal');
                    }}
                    className="min-h-[36px] px-3.5 rounded-lg bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900 shrink-0"
                  >
                    Beralih ke Mode Universal (Semua HP)
                  </button>
                )}
                {tasmiEngineMode === 'universal' && webSpeechSupported && (
                  <button
                    type="button"
                    onClick={() => {
                      universalProviderRef.current.abort();
                      setIsRecording(false);
                      setTasmiEngineMode('web_speech');
                      startTasmiSession(hasProgress, 'web_speech');
                    }}
                    className="min-h-[36px] px-3.5 rounded-lg bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900 shrink-0"
                  >
                    Coba Web Speech Langsung
                  </button>
                )}
              </div>
            )}

            {emptyAudioHint && isRecording && !tasmiError && (
              <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-4 py-2.5 text-xs text-amber-900 dark:text-amber-200">
                Suara belum tertangkap jelas — dekatkan mikrofon HP, baca dengan suara lebih lantang, lalu beri jeda 1 detik atau ketuk &ldquo;Periksa Bacaan Sekarang&rdquo;.
              </div>
            )}

            {tasmiAlignment.lowConfidenceNotice && (
              <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-4 py-2.5 text-xs text-amber-900 dark:text-amber-200">
                Bacaan belum dapat dikenali dengan jelas. Silakan ulangi.
              </div>
            )}

            {/* Hidden Mushaf Tasmi' Canvas with Per-Ayah Markers & Moveable Cursor */}
            <div className="mushaf-canvas rounded-2xl border border-[#D8CEB8] dark:border-stone-800 p-5 sm:p-8 space-y-5">
              {/* Top Legend + View Mode + Mad Guide Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E5DEC9] dark:border-stone-800">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-stone-600 dark:text-stone-400">
                  <span><strong className="text-emerald-700 dark:text-emerald-400">Hijau</strong>: Benar</span>
                  <span><strong className="text-red-700 dark:text-red-400">Merah</strong>: Perlu diperbaiki</span>
                  <span><strong className="text-amber-700 dark:text-amber-400">Kuning</strong>: Kurang jelas / Bantuan</span>
                  <span><strong className="text-sky-700 dark:text-sky-400">Bingkai Biru</strong>: Kursor aktif</span>
                  <span><strong className="text-stone-500">Abu-abu</strong>: Belum dibaca</span>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 p-0.5 rounded-lg bg-stone-200/70 dark:bg-stone-800 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setTasmiLayout('mushaf')}
                      className={`px-2.5 py-1 rounded-md font-medium ${
                        tasmiLayout === 'mushaf'
                          ? 'bg-white dark:bg-[#131C19] text-emerald-900 dark:text-emerald-300'
                          : 'text-stone-600 dark:text-stone-400'
                      }`}
                    >
                      Mengalir (۝)
                    </button>
                    <button
                      type="button"
                      onClick={() => setTasmiLayout('per_ayah')}
                      className={`px-2.5 py-1 rounded-md font-medium ${
                        tasmiLayout === 'per_ayah'
                          ? 'bg-white dark:bg-[#131C19] text-emerald-900 dark:text-emerald-300'
                          : 'text-stone-600 dark:text-stone-400'
                      }`}
                    >
                      Baris Per Ayat
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowMadGuide((v) => !v)}
                    className={`min-h-[30px] px-2.5 rounded-lg border text-[11px] font-medium ${
                      showMadGuide
                        ? 'border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                        : 'border-stone-300 dark:border-stone-700 text-stone-500'
                    }`}
                  >
                    Panduan Mad {showMadGuide ? 'Aktif' : 'Nonaktif'}
                  </button>
                </div>
              </div>

              {/* Interactive Cursor Navigation & Correction Bar */}
              {activeWordItem && (
                <div className="rounded-xl bg-white/80 dark:bg-stone-900/60 border border-stone-200/80 dark:border-stone-800 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="text-stone-700 dark:text-stone-300">
                    <strong>Kursor Aktif:</strong> Ayat {activeWordItem.verseNumber} · Kata ke-
                    {activeWordItem.word.position}
                    {(activeWordItem.status === 'mismatch' || activeWordItem.status === 'uncertain') && (
                      <span className="ml-2 text-red-700 dark:text-red-400 font-medium">
                        (Ucapkan ulang untuk menghapus tanda merah/kuning)
                      </span>
                    )}
                    {tasmiAlignment.correctedCount > 0 && (
                      <span className="ml-2 text-emerald-700 dark:text-emerald-400 font-medium">
                        · {tasmiAlignment.correctedCount} kata berhasil diperbaiki
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleMoveCursorTo(tasmiAlignment.currentWordIndex - 1)}
                      disabled={tasmiAlignment.currentWordIndex <= 0}
                      className="min-h-[34px] px-2.5 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-medium disabled:opacity-40 flex items-center gap-1"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                      Mundur
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveCursorTo(tasmiAlignment.currentWordIndex + 1)}
                      disabled={tasmiAlignment.currentWordIndex >= tasmiAlignment.words.length - 1}
                      className="min-h-[34px] px-2.5 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-medium disabled:opacity-40 flex items-center gap-1"
                    >
                      Maju
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    {redOrYellowCount > 0 && (
                      <button
                        type="button"
                        onClick={handleJumpToNextCorrection}
                        className="min-h-[34px] px-2.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-300 dark:border-red-800 text-red-800 dark:text-red-300 text-xs font-semibold"
                      >
                        Ke Kata Merah/Kuning ({redOrYellowCount})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRetryCurrentVerse()}
                      className="min-h-[34px] px-2.5 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-medium flex items-center gap-1"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Ulangi Ayat {activeWordItem.verseNumber}
                    </button>
                  </div>
                </div>
              )}

              {/* Words Canvas with Preserved Per-Ayah Medallions */}
              {tasmiLoading ? (
                <div className="py-12 flex justify-center">
                  <Loader2 className="w-6 h-6 animate-spin text-emerald-700" />
                </div>
              ) : tasmiLayout === 'mushaf' ? (
                <div
                  dir="rtl"
                  className="font-quran leading-[2.45] flex flex-wrap gap-x-2.5 gap-y-3 items-start"
                  style={{fontSize: `${prefs.arabicFontSize}px`}}
                >
                  {tasmiVerseGroups.map(({verse, wordEntries}) => (
                    <React.Fragment key={verse.verse_key}>
                      {wordEntries.map(({globalIndex, item}) => renderWordButton(item, globalIndex))}
                      {/* Authentic Ayah End Medallion (Always preserved per verse!) */}
                      <button
                        type="button"
                        onClick={() => onPlaySingleVerse(verse)}
                        title={`Ayat ${verse.verse_number} — Ketuk untuk mendengarkan contoh murattal & mad`}
                        className="inline-flex items-center justify-center self-center px-1.5 text-[0.72em] text-[#9A7B2C] dark:text-[#D4AF37] hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors"
                      >
                        ۝{toArabicIndicDigits(verse.verse_number)}
                      </button>
                    </React.Fragment>
                  ))}
                </div>
              ) : (
                <div className="space-y-3">
                  {tasmiVerseGroups.map(({verse, wordEntries}) => {
                    const verseHasError = wordEntries.some(
                      (e) => e.item.status === 'mismatch' || e.item.status === 'uncertain',
                    );
                    const verseAllGreen =
                      wordEntries.length > 0 && wordEntries.every((e) => e.item.status === 'matched');
                    return (
                      <div
                        key={verse.verse_key}
                        className="rounded-xl border border-stone-200/80 dark:border-stone-800 bg-white/60 dark:bg-stone-900/30 p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400">
                          <span className="font-semibold text-stone-700 dark:text-stone-300">
                            Ayat {verse.verse_number}
                            {verseAllGreen && (
                              <span className="ml-2 text-emerald-700 dark:text-emerald-400">· Lengkap</span>
                            )}
                            {verseHasError && (
                              <span className="ml-2 text-red-700 dark:text-red-400">· Ada kata perlu diperbaiki</span>
                            )}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleRetryCurrentVerse(verse.verse_key)}
                              className="px-2 py-1 rounded-md border border-stone-300 dark:border-stone-700 text-[11px] hover:bg-stone-100 dark:hover:bg-stone-800"
                            >
                              Ulangi Ayat Ini
                            </button>
                            <button
                              type="button"
                              onClick={() => onPlaySingleVerse(verse)}
                              className="px-2 py-1 rounded-md border border-stone-300 dark:border-stone-700 text-[11px] flex items-center gap-1 hover:bg-stone-100 dark:hover:bg-stone-800"
                            >
                              <Volume2 className="w-3 h-3" />
                              Dengar
                            </button>
                          </div>
                        </div>

                        <div
                          dir="rtl"
                          className="font-quran leading-[2.45] flex flex-wrap gap-x-2.5 gap-y-3 items-start"
                          style={{fontSize: `${prefs.arabicFontSize}px`}}
                        >
                          {wordEntries.map(({globalIndex, item}) => renderWordButton(item, globalIndex))}
                          <span className="inline-flex items-center self-center px-1 text-[0.72em] text-[#9A7B2C] dark:text-[#D4AF37]">
                            ۝{toArabicIndicDigits(verse.verse_number)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Progressive Hint Toolbar */}
              <div className="pt-4 border-t border-[#E5DEC9] dark:border-stone-800 flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-stone-500 flex items-center gap-1 mr-1">
                  <HelpCircle className="w-3.5 h-3.5" />
                  Bantuan Lupa ({hintsUsed}):
                </span>
                <button
                  type="button"
                  onClick={() => applyTasmiHint('first_letter')}
                  className="min-h-[36px] px-3 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-medium"
                >
                  Huruf Pertama
                </button>
                <button
                  type="button"
                  onClick={() => applyTasmiHint('first_word')}
                  className="min-h-[36px] px-3 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-medium"
                >
                  Kata Pertama
                </button>
                <button
                  type="button"
                  onClick={() => applyTasmiHint('next_word')}
                  className="min-h-[36px] px-3 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-medium flex items-center gap-1"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Kata Berikutnya
                </button>
                <button
                  type="button"
                  onClick={() => applyTasmiHint('one_verse')}
                  className="min-h-[36px] px-3 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-medium"
                >
                  Tampilkan 1 Ayat
                </button>
                <button
                  type="button"
                  onClick={() => applyTasmiHint('audio')}
                  className="min-h-[36px] px-3 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-medium flex items-center gap-1"
                >
                  <Play className="w-3.5 h-3.5" />
                  Putar Murattal
                </button>
              </div>
            </div>

            {/* Evaluation Report Card (Section J) */}
            {tasmiSummary && (
              <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-bold text-stone-900 dark:text-stone-100">
                      Ringkasan Evaluasi Tasmi'
                    </h3>
                    <p className="text-xs text-stone-500 dark:text-stone-400">
                      QS. {activeTasmiSurah.name_simple} : Ayat {tasmiStart}–{tasmiEnd} · Durasi {tasmiSummary.durationSec}{' '}
                      detik · {tasmiSummary.report.correctedCount} kata diperbaiki mandiri
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
                  <div className="rounded-xl bg-stone-50 dark:bg-stone-900/60 p-3">
                    <div className="text-xl font-bold font-mono-num text-emerald-800 dark:text-emerald-400">
                      {tasmiSummary.report.recognizedCount}/{tasmiSummary.report.words.length}
                    </div>
                    <div className="text-xs text-stone-500 mt-0.5">Kata Dikenali</div>
                  </div>
                  <div className="rounded-xl bg-stone-50 dark:bg-stone-900/60 p-3">
                    <div className="text-xl font-bold font-mono-num text-red-700 dark:text-red-400">
                      {tasmiSummary.report.possibleErrors}
                    </div>
                    <div className="text-xs text-stone-500 mt-0.5">Tersisa Keliru</div>
                  </div>
                  <div className="rounded-xl bg-stone-50 dark:bg-stone-900/60 p-3">
                    <div className="text-xl font-bold font-mono-num text-stone-900 dark:text-stone-100">
                      {tasmiSummary.report.repeatedWordsCount}
                    </div>
                    <div className="text-xs text-stone-500 mt-0.5">Pengulangan Kata</div>
                  </div>
                  <div className="rounded-xl bg-stone-50 dark:bg-stone-900/60 p-3">
                    <div className="text-xl font-bold font-mono-num text-amber-700 dark:text-amber-400">
                      {hintsUsed}
                    </div>
                    <div className="text-xs text-stone-500 mt-0.5">Bantuan Digunakan</div>
                  </div>
                </div>

                {/* Mandatory Talaqqi Disclaimer */}
                <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 p-4 text-xs text-amber-950 dark:text-amber-200 leading-relaxed">
                  <strong>Catatan Penting:</strong> Evaluasi pengenalan suara ini merupakan alat bantu mandiri untuk urutan kata dan <strong>tidak menilai ketepatan tajwid, makhraj, maupun panjang-pendek (mad) secara akustik</strong>. Hasil ini tidak menggantikan talaqqi dan tasmi' langsung kepada guru Al-Qur'an.
                </div>

                <div className="flex flex-wrap gap-2">
                  {redOrYellowCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        handleJumpToNextCorrection();
                        startTasmiSession(true);
                      }}
                      className="min-h-[42px] px-4 rounded-xl bg-red-700 text-white text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Mic className="w-4 h-4" />
                      Perbaiki Kata Merah/Kuning ({redOrYellowCount})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => startTasmiSession(false)}
                    className="min-h-[42px] px-4 rounded-xl bg-emerald-800 text-white text-xs font-semibold flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Ulangi Seluruh Hafalan
                  </button>
                  <button
                    type="button"
                    onClick={() => onPlayVerses(tasmiVerses)}
                    className="min-h-[42px] px-4 rounded-xl border border-stone-300 dark:border-stone-700 text-xs font-medium flex items-center gap-1.5"
                  >
                    <Volume2 className="w-4 h-4" />
                    Dengarkan Murattal
                  </button>
                  <button
                    type="button"
                    disabled={tasmiSummary.saved}
                    onClick={() => void handleSaveTasmiEvaluation()}
                    className="min-h-[42px] px-4 rounded-xl border border-stone-300 dark:border-stone-700 text-xs font-medium flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    {tasmiSummary.saved ? 'Hasil Tersimpan' : 'Simpan Hasil'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleAddTasmiToMurajaah()}
                    className="min-h-[42px] px-4 rounded-xl border border-emerald-700 text-emerald-800 dark:text-emerald-400 text-xs font-medium"
                  >
                    + Tambahkan ke Jadwal Murajaah
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
};
