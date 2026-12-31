import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  Loader2,
  Maximize2,
  Minimize2,
  Play,
  Plus,
  Repeat,
  Search,
  Volume2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {toArabicIndicDigits} from '../data/i18n';
import {buildWordAudioUrl, VERIFIED_RECITERS, VERIFIED_TAFSIRS} from '../data/reciters';
import {db} from '../db/sakitaDb';
import {
  downloadSurahAudioOffline,
  enhanceTafsirBundle,
  getSurahById,
  getTafsirBundleForVerse,
  getVersesByChapter,
  getVersesByHizbOrRub,
  getVersesByPage,
  getVersesByRuku,
  JUZS,
  searchCachedAndSurahs,
  SURAHS,
} from '../services/quranApi';
import type {
  CustomTikrarMarker,
  MemorizationMode,
  MushafMode,
  QuranWord,
  TafsirBundle,
  TikrarConfig,
  UserPreferences,
  Verse,
} from '../types/quran';
import type {ActiveWordRange} from '../hooks/useQuranAudio';
import {ThemeSwatchPicker} from './ThemeSwatchPicker';

interface MushafViewProps {
  prefs: UserPreferences;
  onUpdatePrefs: (patch: Partial<UserPreferences>) => void;
  initialSurahId: number;
  initialPage: number;
  initialMode: MushafMode;
  initialMemoMode?: MemorizationMode;
  activePlayingVerseKey: string | null;
  activeWordRange?: ActiveWordRange | null;
  onPlayVerses: (verses: Verse[], startFromKey?: string, customTikrar?: TikrarConfig) => void;
  onPlaySingleVerse: (verse: Verse) => void;
  onPlayCustomMarkerSequence?: (verse: Verse, markers: CustomTikrarMarker[], startMarkerIdx?: number) => void;
  onPlayCustomWordSegment?: (verse: Verse, startWordPos: number, endWordPos: number) => void;
  onAddTargetFromVerse: (verse: Verse) => void;
  onOpenTasmiForRange: (surahId: number, startVerse: number, endVerse: number) => void;
  onOpenTikrarSettings: () => void;
}

const BISMILLAH_UTHMANI = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ';

const MUSHAF_MODES: Array<{id: MushafMode; label: string}> = [
  {id: 'ayah', label: 'Per Ayat'},
  {id: 'page', label: 'Per Halaman'},
  {id: 'maqra', label: 'Maqra\' / \'Ain'},
  {id: 'juz_surah', label: 'Juz & Hizb'},
  {id: 'line', label: 'Per Baris'},
  {id: 'range', label: 'Rentang Bebas'},
];

const MEMO_MODES: Array<{id: MemorizationMode; label: string}> = [
  {id: 'read_listen', label: 'Baca & Dengarkan'},
  {id: 'listen_imitate', label: 'Dengarkan & Tirukan'},
  {id: 'assist_25', label: 'Sembunyi 25%'},
  {id: 'assist_50', label: 'Sembunyi 50%'},
  {id: 'assist_75', label: 'Sembunyi 75%'},
  {id: 'assist_first_word', label: 'Kata Pertama Saja'},
  {id: 'assist_last_word', label: 'Kata Terakhir Saja'},
  {id: 'blind', label: 'Tanpa Melihat'},
  {id: 'word_by_word', label: 'Hafalan Per Kata'},
  {id: 'sambung_ayat', label: 'Sambung Ayat'},
];

const MARKER_WORD_STYLES = [
  'bg-emerald-100/90 dark:bg-emerald-950/70 text-emerald-950 dark:text-emerald-100 ring-1 ring-emerald-500/60',
  'bg-sky-100/90 dark:bg-sky-950/70 text-sky-950 dark:text-sky-100 ring-1 ring-sky-500/60',
  'bg-violet-100/90 dark:bg-violet-950/70 text-violet-950 dark:text-violet-100 ring-1 ring-violet-500/60',
  'bg-rose-100/90 dark:bg-rose-950/70 text-rose-950 dark:text-rose-100 ring-1 ring-rose-500/60',
  'bg-amber-100/90 dark:bg-amber-950/70 text-amber-950 dark:text-amber-100 ring-1 ring-amber-500/60',
];

const MARKER_CHIP_STYLES = [
  'border-emerald-600/40 bg-emerald-50/90 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200',
  'border-sky-600/40 bg-sky-50/90 dark:bg-sky-950/50 text-sky-900 dark:text-sky-200',
  'border-violet-600/40 bg-violet-50/90 dark:bg-violet-950/50 text-violet-900 dark:text-violet-200',
  'border-rose-600/40 bg-rose-50/90 dark:bg-rose-950/50 text-rose-900 dark:text-rose-200',
  'border-amber-600/40 bg-amber-50/90 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200',
];

function deterministicWordMask(verseId: number, wordPos: number, ratio: number): boolean {
  const hash = ((verseId * 31 + wordPos * 17) % 100) / 100;
  return hash < ratio;
}

export const MushafView: React.FC<MushafViewProps> = ({
  prefs,
  onUpdatePrefs,
  initialSurahId,
  initialPage,
  initialMode,
  initialMemoMode = 'read_listen',
  activePlayingVerseKey,
  activeWordRange = null,
  onPlayVerses,
  onPlaySingleVerse,
  onPlayCustomMarkerSequence,
  onPlayCustomWordSegment,
  onAddTargetFromVerse,
  onOpenTasmiForRange,
  onOpenTikrarSettings,
}) => {
  const [mode, setMode] = useState<MushafMode>(initialMode);
  const [memoMode, setMemoMode] = useState<MemorizationMode>(initialMemoMode);
  const [surahId, setSurahId] = useState<number>(initialSurahId);
  const [pageNumber, setPageNumber] = useState<number>(initialPage);
  const [rukuNumber, setRukuNumber] = useState<number>(1);
  const [divisionKind, setDivisionKind] = useState<'juz' | 'hizb' | 'rub'>('juz');
  const [divisionNumber, setDivisionNumber] = useState<number>(1);
  const [rangeStart, setRangeStart] = useState<number>(1);
  const [rangeEnd, setRangeEnd] = useState<number>(7);

  const [verses, setVerses] = useState<Verse[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Page view zoom & fullscreen
  const [pageZoom, setPageZoom] = useState<number>(100);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [jumpPageInput, setJumpPageInput] = useState<string>(String(initialPage));
  const [activeLineIdx, setActiveLineIdx] = useState<number>(0);

  // Interactive states
  const [bookmarkedKeys, setBookmarkedKeys] = useState<Set<string>>(new Set());
  const [difficultKeys, setDifficultKeys] = useState<Set<string>>(new Set());
  const [revealedWords, setRevealedWords] = useState<Set<string>>(new Set());
  const [wordStepCount, setWordStepCount] = useState<Record<string, number>>({});
  const [meaningFocusMode, setMeaningFocusMode] = useState<boolean>(false);

  // Modals / Popovers
  const [selectedWord, setSelectedWord] = useState<{
    word: QuranWord;
    verse: Verse;
    wordPosition: number;
  } | null>(null);
  const [wordAudioStatus, setWordAudioStatus] = useState<'idle' | 'playing' | 'error'>('idle');
  const [tafsirVerse, setTafsirVerse] = useState<Verse | null>(null);
  const [tafsirSourceId, setTafsirSourceId] = useState<number>(VERIFIED_TAFSIRS[0].id);
  const [tafsirBundle, setTafsirBundle] = useState<TafsirBundle | null>(null);
  const [tafsirViewTab, setTafsirViewTab] = useState<'all' | 'ar' | 'id' | 'en'>('all');
  const [showRawUnvocalized, setShowRawUnvocalized] = useState<boolean>(false);
  const [tafsirLoading, setTafsirLoading] = useState<boolean>(false);
  const [tafsirEnhancing, setTafsirEnhancing] = useState<boolean>(false);
  const [tafsirError, setTafsirError] = useState<string | null>(null);
  const [tafsirEnhanceError, setTafsirEnhanceError] = useState<string | null>(null);
  const [tafsirRetryNonce, setTafsirRetryNonce] = useState<number>(0);
  const [showNavigator, setShowNavigator] = useState<boolean>(false);
  const [navSearch, setNavSearch] = useState<string>('');
  const [searchResults, setSearchResults] = useState<{surahs: typeof SURAHS; verses: Verse[]}>({
    surahs: [],
    verses: [],
  });

  // Offline download state
  const [downloadingAudio, setDownloadingAudio] = useState<boolean>(false);
  const [downloadProgress, setDownloadProgress] = useState<{done: number; total: number} | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Multi-marker Pilihan Pengguna direct marking state
  const isCustomWaqafMode = prefs.defaultTikrar.waqafMode === 'custom';
  const [isMarkingCustomMode, setIsMarkingCustomMode] = useState<boolean>(isCustomWaqafMode);
  const [pendingCustomStart, setPendingCustomStart] = useState<{
    verseKey: string;
    verseNumber: number;
    wordPos: number;
    wordText: string;
  } | null>(null);

  useEffect(() => {
    setIsMarkingCustomMode(isCustomWaqafMode);
    if (!isCustomWaqafMode) {
      setPendingCustomStart(null);
    }
  }, [isCustomWaqafMode]);

  const customVerseMarkersMap = prefs.defaultTikrar.customVerseMarkers || {};
  const waqafRepeatCount = prefs.defaultTikrar.waqafRepeat ?? 3;

  const getVerseCustomMarkers = useCallback(
    (verseKey: string): CustomTikrarMarker[] => customVerseMarkersMap[verseKey] || [],
    [customVerseMarkersMap],
  );

  const updateVerseCustomMarkers = useCallback(
    (verseKey: string, nextMarkers: CustomTikrarMarker[]) => {
      const prevMap = prefs.defaultTikrar.customVerseMarkers || {};
      const nextMap = {...prevMap};
      if (nextMarkers.length === 0) {
        delete nextMap[verseKey];
      } else {
        nextMap[verseKey] = nextMarkers;
      }
      onUpdatePrefs({
        defaultTikrar: {
          ...prefs.defaultTikrar,
          waqafMode: 'custom',
          customVerseMarkers: nextMap,
        },
      });
    },
    [onUpdatePrefs, prefs.defaultTikrar],
  );

  const getWordMarkerVisual = useCallback(
    (verseKey: string, wordPos: number) => {
      const markers = customVerseMarkersMap[verseKey] || [];
      const isPendingStart =
        pendingCustomStart?.verseKey === verseKey && pendingCustomStart.wordPos === wordPos;
      const coveringIdx = markers.findIndex((m) => wordPos >= m.startWordPos && wordPos <= m.endWordPos);
      const startNums: number[] = [];
      const endNums: number[] = [];
      markers.forEach((m, i) => {
        if (m.startWordPos === wordPos) startNums.push(i + 1);
        if (m.endWordPos === wordPos) endNums.push(i + 1);
      });
      let badge: string | null = null;
      if (isPendingStart) {
        badge = `▶#${markers.length + 1}`;
      } else if (startNums.length > 0 || endNums.length > 0) {
        badge = [...startNums.map((n) => `▶${n}`), ...endNums.map((n) => `${n}■`)].join(' ');
      }
      return {isPendingStart, coveringIdx, badge};
    },
    [customVerseMarkersMap, pendingCustomStart],
  );

  const touchStartX = useRef<number | null>(null);
  const wordAudioRef = useRef<HTMLAudioElement | null>(null);

  const currentSurah = useMemo(() => getSurahById(surahId), [surahId]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 3200);
  }, []);

  // Load bookmarks and difficult verses
  const refreshMarkers = useCallback(async () => {
    const [bms, diffs] = await Promise.all([db.bookmarks.toArray(), db.difficultVerses.toArray()]);
    setBookmarkedKeys(new Set(bms.map((b) => b.verse_key)));
    setDifficultKeys(new Set(diffs.map((d) => d.verse_key)));
  }, []);

  useEffect(() => {
    void refreshMarkers();
  }, [refreshMarkers]);

  // Sync range bounds when surah changes
  useEffect(() => {
    const s = getSurahById(surahId);
    setRangeStart(1);
    setRangeEnd(Math.min(7, s.verses_count));
  }, [surahId]);

  // Fetch verified verses for active mode
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      setRevealedWords(new Set());
      setWordStepCount({});
      setActiveLineIdx(0);

      try {
        let data: Verse[] = [];
        if (mode === 'ayah' || mode === 'range') {
          data = await getVersesByChapter(surahId, prefs.translationId);
        } else if (mode === 'page' || mode === 'line') {
          data = await getVersesByPage(pageNumber, prefs.translationId);
        } else if (mode === 'maqra') {
          data = await getVersesByRuku(rukuNumber, prefs.translationId);
        } else if (mode === 'juz_surah') {
          data = await getVersesByHizbOrRub(divisionKind, divisionNumber, prefs.translationId);
        }

        if (!cancelled) {
          setVerses(data);
          if (data.length > 0) {
            const first = data[0];
            onUpdatePrefs({
              lastRead: {
                surahId: first.surahId,
                verseNumber: first.verse_number,
                pageNumber: first.page_number,
                mode,
                updatedAt: Date.now(),
              },
            });
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Gagal memuat ayat Al-Qur\'an.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [mode, surahId, pageNumber, rukuNumber, divisionKind, divisionNumber, prefs.translationId]);

  // Filtered verses for custom range mode
  const displayedVerses = useMemo(() => {
    if (mode !== 'range') return verses;
    const s = Math.max(1, Math.min(rangeStart, rangeEnd));
    const e = Math.max(rangeStart, rangeEnd);
    return verses.filter((v) => v.verse_number >= s && v.verse_number <= e);
  }, [mode, verses, rangeStart, rangeEnd]);

  // Progressive windowed rendering for long surahs/juzs (smooth 60fps on low-RAM phones)
  const VERSE_BATCH_SIZE = 25;
  const [visibleVerseCount, setVisibleVerseCount] = useState(VERSE_BATCH_SIZE);
  const loadMoreVersesRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setVisibleVerseCount(VERSE_BATCH_SIZE);
  }, [mode, surahId, pageNumber, rukuNumber, divisionKind, divisionNumber, rangeStart, rangeEnd]);

  useEffect(() => {
    if (!activePlayingVerseKey) return;
    const activeIdx = displayedVerses.findIndex((v) => v.verse_key === activePlayingVerseKey);
    if (activeIdx >= visibleVerseCount) {
      setVisibleVerseCount(Math.min(displayedVerses.length, activeIdx + VERSE_BATCH_SIZE));
    }
  }, [activePlayingVerseKey, displayedVerses, visibleVerseCount]);

  useEffect(() => {
    const sentinel = loadMoreVersesRef.current;
    if (!sentinel || visibleVerseCount >= displayedVerses.length) return;
    if (typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleVerseCount((c) => Math.min(displayedVerses.length, c + VERSE_BATCH_SIZE));
        }
      },
      {rootMargin: '500px 0px'},
    );
    obs.observe(sentinel);
    return () => obs.disconnect();
  }, [displayedVerses.length, visibleVerseCount, mode]);

  const renderedVerses = useMemo(
    () => displayedVerses.slice(0, visibleVerseCount),
    [displayedVerses, visibleVerseCount],
  );

  // Group words strictly by verified Mushaf Madinah `line_number` for Page & Line modes
  const pageLines = useMemo(() => {
    const map = new Map<
      number,
      Array<{word: QuranWord; verse: Verse; isSurahStart: boolean; surahId: number}>
    >();

    for (const v of displayedVerses) {
      for (let i = 0; i < v.words.length; i++) {
        const w = v.words[i];
        const ln = w.line_number || 1;
        if (!map.has(ln)) map.set(ln, []);
        map.get(ln)!.push({
          word: w,
          verse: v,
          isSurahStart: v.verse_number === 1 && i === 0,
          surahId: v.surahId,
        });
      }
    }

    return Array.from(map.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([lineNumber, items]) => ({lineNumber, items}));
  }, [displayedVerses]);

  // Search handler inside navigator modal
  useEffect(() => {
    if (!navSearch.trim()) {
      setSearchResults({surahs: SURAHS, verses: []});
      return;
    }
    let active = true;
    searchCachedAndSurahs(navSearch).then((res) => {
      if (active) setSearchResults(res);
    });
    return () => {
      active = false;
    };
  }, [navSearch]);

  // Load Tafsir (verified primary text + Nahwu/Sharaf harakat + ID & EN translations)
  useEffect(() => {
    if (!tafsirVerse) return;
    let active = true;
    setTafsirLoading(true);
    setTafsirEnhancing(false);
    setTafsirError(null);
    setTafsirEnhanceError(null);
    setTafsirBundle(null);

    getTafsirBundleForVerse(tafsirSourceId, tafsirVerse.verse_key)
      .then((baseBundle) => {
        if (!active) return;
        setTafsirBundle(baseBundle);
        setTafsirLoading(false);

        const needsWork =
          (baseBundle.sourceLanguage === 'ar' && !baseBundle.vocalizedArabic) ||
          !baseBundle.translationId ||
          (baseBundle.sourceLanguage === 'ar' && !baseBundle.translationEn);

        if (needsWork) {
          setTafsirEnhancing(true);
          enhanceTafsirBundle(baseBundle)
            .then((enriched) => {
              if (active) setTafsirBundle(enriched);
            })
            .catch((err) => {
              if (active) {
                setTafsirEnhanceError(
                  err instanceof Error
                    ? err.message
                    : 'Gagal melengkapi harakat & terjemahan kitab tafsir.',
                );
              }
            })
            .finally(() => {
              if (active) setTafsirEnhancing(false);
            });
        }
      })
      .catch((e) => {
        if (active) {
          setTafsirError(e instanceof Error ? e.message : 'Gagal memuat tafsir.');
          setTafsirLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [tafsirVerse, tafsirSourceId, tafsirRetryNonce]);

  const toggleBookmark = async (verse: Verse) => {
    if (bookmarkedKeys.has(verse.verse_key)) {
      await db.bookmarks.where('verse_key').equals(verse.verse_key).delete();
      showToast(`Bookmark QS. ${getSurahById(verse.surahId).name_simple}:${verse.verse_number} dihapus.`);
    } else {
      await db.bookmarks.add({
        verse_key: verse.verse_key,
        surahId: verse.surahId,
        verseNumber: verse.verse_number,
        page_number: verse.page_number,
        createdAt: Date.now(),
      });
      showToast(`Ayat ${verse.verse_key} disimpan ke Bookmark.`);
    }
    await refreshMarkers();
  };

  const toggleDifficult = async (verse: Verse) => {
    if (difficultKeys.has(verse.verse_key)) {
      await db.difficultVerses.delete(verse.verse_key);
      showToast(`Tanda ayat sulit ${verse.verse_key} dihapus.`);
    } else {
      await db.difficultVerses.put({
        verse_key: verse.verse_key,
        surahId: verse.surahId,
        verseNumber: verse.verse_number,
        note: 'Perlu pengulangan khusus',
        errorCount: 1,
        updatedAt: Date.now(),
      });
      showToast(`Ayat ${verse.verse_key} ditandai sebagai ayat sulit.`);
    }
    await refreshMarkers();
  };

  const stopWordAudio = useCallback(() => {
    const audio = wordAudioRef.current;
    if (!audio) return;
    try {
      audio.pause();
      audio.currentTime = 0;
    } catch {
      // Ignore reset errors on unloaded audio
    }
    setWordAudioStatus('idle');
  }, []);

  useEffect(() => {
    return () => {
      stopWordAudio();
    };
  }, [stopWordAudio]);

  const playWordAudio = useCallback((verse: Verse, word: QuranWord, wordPosition: number) => {
    const url = buildWordAudioUrl(word.audio_url, verse.verse_key, wordPosition, word.location);
    if (!url) {
      setWordAudioStatus('error');
      return;
    }
    if (!wordAudioRef.current) {
      wordAudioRef.current = new Audio();
    }
    const audio = wordAudioRef.current;
    try {
      audio.pause();
      audio.currentTime = 0;
    } catch {
      // Ignore reset errors
    }
    audio.onplaying = () => setWordAudioStatus('playing');
    audio.onended = () => setWordAudioStatus('idle');
    audio.onerror = () => setWordAudioStatus('error');
    audio.src = url;
    audio.load();
    setWordAudioStatus('playing');
    audio.play().catch(() => {
      setWordAudioStatus('error');
    });
  }, []);

  const isWordHidden = (verse: Verse, word: QuranWord, wordIndexInVerse: number, totalWordsInVerse: number): boolean => {
    if (word.char_type_name === 'end') return false;
    const key = `${verse.verse_key}:${word.position}`;
    if (revealedWords.has(key)) return false;

    switch (memoMode) {
      case 'read_listen':
      case 'listen_imitate':
        return false;
      case 'blind':
        return true;
      case 'assist_25':
        return deterministicWordMask(verse.id, word.position, 0.25);
      case 'assist_50':
        return deterministicWordMask(verse.id, word.position, 0.5);
      case 'assist_75':
        return deterministicWordMask(verse.id, word.position, 0.75);
      case 'assist_first_word':
        return wordIndexInVerse > 0;
      case 'assist_last_word':
        return wordIndexInVerse < totalWordsInVerse - 1;
      case 'word_by_word': {
        const shown = wordStepCount[verse.verse_key] ?? 1;
        return wordIndexInVerse >= shown;
      }
      case 'sambung_ayat': {
        // First displayed verse visible; subsequent verses hidden until user taps
        return displayedVerses.length > 1 && verse.verse_key !== displayedVerses[0].verse_key;
      }
      default:
        return false;
    }
  };

  const handleWordClick = (verse: Verse, word: QuranWord, hidden: boolean, wordPosition: number) => {
    if (word.char_type_name === 'end') return;
    const key = `${verse.verse_key}:${word.position}`;
    if (hidden) {
      setRevealedWords((prev) => new Set(prev).add(key));
      return;
    }
    const safePosition = wordPosition >= 1 ? wordPosition : word.position;

    // Direct 2-tap multi-marker mode when Pilihan Pengguna is active
    if (isCustomWaqafMode && isMarkingCustomMode) {
      const existingMarkers = getVerseCustomMarkers(verse.verse_key);
      if (!pendingCustomStart || pendingCustomStart.verseKey !== verse.verse_key) {
        setPendingCustomStart({
          verseKey: verse.verse_key,
          verseNumber: verse.verse_number,
          wordPos: safePosition,
          wordText: word.text_uthmani,
        });
        showToast(
          `Mulai Pilihan #${existingMarkers.length + 1} di Ayat ${verse.verse_number} Kata ${safePosition}. Sekarang ketuk kata tempat BERHENTI.`,
        );
      } else {
        const startPos = Math.min(pendingCustomStart.wordPos, safePosition);
        const endPos = Math.max(pendingCustomStart.wordPos, safePosition);
        const nextNum = existingMarkers.length + 1;
        const nextMarker: CustomTikrarMarker = {
          id: `cm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          startWordPos: startPos,
          endWordPos: endPos,
        };
        updateVerseCustomMarkers(verse.verse_key, [...existingMarkers, nextMarker]);
        setPendingCustomStart(null);
        showToast(
          `Tanda Pilihan #${nextNum} tersimpan (Kata ${startPos}–${endPos}). Ketuk lagi untuk tanda berikutnya atau tekan Putar.`,
        );
      }
      return;
    }

    setSelectedWord({word, verse, wordPosition: safePosition});
    if (!prefs.dataSaverMode) {
      playWordAudio(verse, word, safePosition);
    } else {
      setWordAudioStatus('idle');
    }
  };

  const handleStartListenAll = () => {
    if (displayedVerses.length === 0) return;
    const customCfg: TikrarConfig | undefined =
      memoMode === 'listen_imitate'
        ? {...prefs.defaultTikrar, pauseMode: 'match_verse', imitationPrompt: true}
        : undefined;
    onPlayVerses(displayedVerses, undefined, customCfg);
    onUpdatePrefs({
      lastMemorized: {
        surahId: displayedVerses[0].surahId,
        verseNumber: displayedVerses[0].verse_number,
        pageNumber: displayedVerses[0].page_number,
        mode,
        updatedAt: Date.now(),
      },
    });
  };

  const handleDownloadOfflineAudio = async () => {
    if (downloadingAudio) return;
    const targetSurahId = displayedVerses[0]?.surahId || surahId;
    setDownloadingAudio(true);
    setDownloadProgress({done: 0, total: getSurahById(targetSurahId).verses_count});
    try {
      await downloadSurahAudioOffline(targetSurahId, prefs.reciterId, (done, total) => {
        setDownloadProgress({done, total});
      });
      showToast(`Audio ${getSurahById(targetSurahId).name_simple} berhasil disimpan untuk offline.`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Gagal mengunduh audio offline.');
    } finally {
      setDownloadingAudio(false);
      setDownloadProgress(null);
    }
  };

  const handlePageSwipeStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handlePageSwipeEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || (mode !== 'page' && mode !== 'line')) return;
    const delta = e.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) < 60) return;
    // RTL Mushaf swipe: swipe right -> next page, swipe left -> previous page
    if (delta > 0 && pageNumber < 604) {
      setPageNumber((p) => p + 1);
      setJumpPageInput(String(pageNumber + 1));
    } else if (delta < 0 && pageNumber > 1) {
      setPageNumber((p) => p - 1);
      setJumpPageInput(String(pageNumber - 1));
    }
  };

  const activeReciterName = VERIFIED_RECITERS.find((r) => r.id === prefs.reciterId)?.name || '';
  const isSpecialOpeningPage = mode === 'page' && (pageNumber === 1 || pageNumber === 2);

  return (
    <div
      className={`${
        isFullscreen
          ? 'fixed inset-0 z-50 overflow-y-auto mushaf-canvas p-4 sm:p-6'
          : 'mx-auto max-w-5xl px-4 sm:px-6 pt-5 pb-36'
      }`}
    >
      {/* Toast Notification */}
      {toastMsg && (
        <div
          role="status"
          className="fixed top-20 right-4 z-50 max-w-sm rounded-xl bg-emerald-900 text-emerald-50 px-4 py-2.5 text-xs font-medium shadow-lg"
        >
          {toastMsg}
        </div>
      )}

      {/* Top Mushaf Control Bar */}
      <div className="space-y-3 mb-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Current Location Selector Button */}
          <button
            type="button"
            onClick={() => setShowNavigator(true)}
            className="min-h-[44px] flex items-center gap-3 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] px-4 py-2 text-left hover:border-emerald-700/60 transition-colors"
          >
            <BookOpen className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <div>
              <div className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                {mode === 'page' || mode === 'line'
                  ? `Halaman ${pageNumber} · ${displayedVerses[0] ? getSurahById(displayedVerses[0].surahId).name_simple : ''}`
                  : mode === 'maqra'
                    ? `Maqra' / Ruku' ke-${rukuNumber} (dari 556)`
                    : mode === 'juz_surah'
                      ? `${divisionKind === 'juz' ? 'Juz' : divisionKind === 'hizb' ? 'Hizb' : 'Rub\' Hizb'} ${divisionNumber}`
                      : `${currentSurah.id}. ${currentSurah.name_simple}`}
              </div>
              <div className="text-xs text-stone-500 dark:text-stone-400">
                {mode === 'ayah' || mode === 'range'
                  ? `${currentSurah.translated_name_id} · ${currentSurah.verses_count} Ayat · Hal. ${currentSurah.pages[0]}–${currentSurah.pages[1]}`
                  : displayedVerses[0]
                    ? `Juz ${displayedVerses[0].juz_number} · Hizb ${displayedVerses[0].hizb_number} · Ruku' ${displayedVerses[0].ruku_number}`
                    : 'Ketuk untuk berpindah Surah, Juz, atau Halaman'}
              </div>
            </div>
          </button>

          {/* Primary Play & Action Strip */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleStartListenAll}
              disabled={loading || displayedVerses.length === 0}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900 dark:bg-emerald-700 dark:hover:bg-emerald-600 disabled:opacity-50 flex items-center gap-2 whitespace-nowrap transition-colors"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Putar & Tikrar ({prefs.defaultTikrar.verseRepeat === 0 ? '∞' : `${prefs.defaultTikrar.verseRepeat}×`})
            </button>

            <button
              type="button"
              onClick={onOpenTikrarSettings}
              className="min-h-[42px] px-3.5 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#131C19] text-stone-800 dark:text-stone-200 text-xs font-medium hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center gap-1.5 whitespace-nowrap"
            >
              <Repeat className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
              Atur Tikrar & Qari
            </button>

            <button
              type="button"
              onClick={() => {
                if (displayedVerses.length > 0) {
                  onOpenTasmiForRange(
                    displayedVerses[0].surahId,
                    displayedVerses[0].verse_number,
                    displayedVerses[displayedVerses.length - 1].verse_number,
                  );
                }
              }}
              className="min-h-[42px] px-3.5 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#131C19] text-stone-800 dark:text-stone-200 text-xs font-medium hover:bg-stone-100 dark:hover:bg-stone-800 whitespace-nowrap"
            >
              Uji Tasmi'
            </button>

            <button
              type="button"
              onClick={handleDownloadOfflineAudio}
              disabled={downloadingAudio}
              title={`Unduh audio offline (${activeReciterName})`}
              className="min-h-[42px] px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#131C19] text-stone-700 dark:text-stone-200 text-xs font-medium hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center gap-1.5 whitespace-nowrap"
            >
              {downloadingAudio ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span className="font-mono-num">
                    {downloadProgress ? `${downloadProgress.done}/${downloadProgress.total}` : '...'}
                  </span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Audio Offline</span>
                </>
              )}
            </button>

            {mode === 'page' && (
              <button
                type="button"
                onClick={() => setIsFullscreen((f) => !f)}
                aria-label={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
                className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#131C19] text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
            )}
          </div>
        </div>

        {/* 6 Mushaf View Mode Tabs */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-stone-200/70 dark:bg-stone-900 overflow-x-auto">
          {MUSHAF_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                mode === m.id
                  ? 'bg-white dark:bg-[#1A2622] text-emerald-900 dark:text-emerald-300 shadow-xs font-semibold'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Contextual Controls Bar (Memorization Mode + Mode-specific Controls) */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          {/* Memorization Method Selector */}
          <div className="flex items-center gap-2 flex-wrap">
            <label htmlFor="memo-mode-select" className="text-xs font-medium text-stone-500 dark:text-stone-400">
              Mode Hafalan:
            </label>
            <select
              id="memo-mode-select"
              value={memoMode}
              onChange={(e) => {
                setMemoMode(e.target.value as MemorizationMode);
                setRevealedWords(new Set());
              }}
              className="min-h-[38px] rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#131C19] px-3 text-xs font-medium text-stone-800 dark:text-stone-200"
            >
              {MEMO_MODES.map((mm) => (
                <option key={mm.id} value={mm.id}>
                  {mm.label}
                </option>
              ))}
            </select>

            {memoMode !== 'read_listen' && memoMode !== 'listen_imitate' && (
              <button
                type="button"
                onClick={() => setRevealedWords(new Set())}
                className="min-h-[36px] px-2.5 rounded-lg border border-stone-300 dark:border-stone-700 text-xs text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center gap-1"
              >
                <EyeOff className="w-3.5 h-3.5" />
                Sembunyikan Lagi
              </button>
            )}

            <button
              type="button"
              onClick={() => setMeaningFocusMode((v) => !v)}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-medium border transition-colors ${
                meaningFocusMode
                  ? 'border-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                  : 'border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-300'
              }`}
            >
              Hafalan dengan Makna
            </button>

            {/* Quick Eye-Comfort Background Swatch Picker */}
            <div className="pl-1">
              <ThemeSwatchPicker
                value={prefs.theme}
                onChange={(theme) => onUpdatePrefs({theme})}
                variant="compact"
              />
            </div>
          </div>

          {/* Mode-Specific Selectors */}
          {(mode === 'page' || mode === 'line') && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const nextP = Math.min(604, pageNumber + 1);
                  setPageNumber(nextP);
                  setJumpPageInput(String(nextP));
                }}
                disabled={pageNumber >= 604}
                className="min-h-[38px] px-2.5 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-medium disabled:opacity-40 flex items-center gap-1"
                title="Halaman berikutnya (Mushaf kanan ke kiri)"
              >
                <ChevronLeft className="w-4 h-4" />
                Hal. +1
              </button>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const p = parseInt(jumpPageInput, 10);
                  if (p >= 1 && p <= 604) setPageNumber(p);
                }}
                className="flex items-center gap-1"
              >
                <input
                  type="number"
                  min={1}
                  max={604}
                  value={jumpPageInput}
                  onChange={(e) => setJumpPageInput(e.target.value)}
                  aria-label="Lompat ke nomor halaman"
                  className="w-16 min-h-[38px] rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-2 text-center text-xs font-mono-num"
                />
                <span className="text-xs text-stone-500">/ 604</span>
              </form>
              <button
                type="button"
                onClick={() => {
                  const prevP = Math.max(1, pageNumber - 1);
                  setPageNumber(prevP);
                  setJumpPageInput(String(prevP));
                }}
                disabled={pageNumber <= 1}
                className="min-h-[38px] px-2.5 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-medium disabled:opacity-40 flex items-center gap-1"
              >
                Hal. -1
                <ChevronRight className="w-4 h-4" />
              </button>

              {mode === 'page' && (
                <div className="hidden sm:flex items-center gap-1 ml-1">
                  <button
                    type="button"
                    onClick={() => setPageZoom((z) => Math.max(75, z - 10))}
                    aria-label="Perkecil zoom halaman"
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-stone-300 dark:border-stone-700"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-xs font-mono-num w-10 text-center">{pageZoom}%</span>
                  <button
                    type="button"
                    onClick={() => setPageZoom((z) => Math.min(135, z + 10))}
                    aria-label="Perbesar zoom halaman"
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-stone-300 dark:border-stone-700"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}

          {mode === 'maqra' && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRukuNumber((r) => Math.max(1, r - 1))}
                disabled={rukuNumber <= 1}
                className="min-h-[38px] px-3 rounded-lg border border-stone-300 dark:border-stone-700 text-xs disabled:opacity-40"
              >
                Ruku' Sebelumnya
              </button>
              <input
                type="number"
                min={1}
                max={556}
                value={rukuNumber}
                onChange={(e) => {
                  const v = parseInt(e.target.value, 10);
                  if (v >= 1 && v <= 556) setRukuNumber(v);
                }}
                aria-label="Nomor Ruku"
                className="w-16 min-h-[38px] rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-2 text-center text-xs font-mono-num"
              />
              <button
                type="button"
                onClick={() => setRukuNumber((r) => Math.min(556, r + 1))}
                disabled={rukuNumber >= 556}
                className="min-h-[38px] px-3 rounded-lg border border-stone-300 dark:border-stone-700 text-xs disabled:opacity-40"
              >
                Ruku' Berikutnya
              </button>
            </div>
          )}

          {mode === 'juz_surah' && (
            <div className="flex items-center gap-2">
              <select
                value={divisionKind}
                onChange={(e) => {
                  setDivisionKind(e.target.value as 'juz' | 'hizb' | 'rub');
                  setDivisionNumber(1);
                }}
                aria-label="Jenis pembagian"
                className="min-h-[38px] rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-2.5 text-xs"
              >
                <option value="juz">Juz (1–30)</option>
                <option value="hizb">Hizb (1–60)</option>
                <option value="rub">Rub' Hizb (1–240)</option>
              </select>
              <input
                type="number"
                min={1}
                max={divisionKind === 'juz' ? 30 : divisionKind === 'hizb' ? 60 : 240}
                value={divisionNumber}
                onChange={(e) => {
                  const max = divisionKind === 'juz' ? 30 : divisionKind === 'hizb' ? 60 : 240;
                  const v = parseInt(e.target.value, 10);
                  if (v >= 1 && v <= max) setDivisionNumber(v);
                }}
                aria-label="Nomor pembagian"
                className="w-16 min-h-[38px] rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-2 text-center text-xs font-mono-num"
              />
            </div>
          )}

          {mode === 'range' && (
            <div className="flex items-center gap-2 text-xs">
              <span>Ayat</span>
              <input
                type="number"
                min={1}
                max={currentSurah.verses_count}
                value={rangeStart}
                onChange={(e) => setRangeStart(Math.max(1, Math.min(currentSurah.verses_count, Number(e.target.value) || 1)))}
                aria-label="Ayat awal"
                className="w-16 min-h-[38px] rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-2 text-center font-mono-num"
              />
              <span>sampai</span>
              <input
                type="number"
                min={1}
                max={currentSurah.verses_count}
                value={rangeEnd}
                onChange={(e) => setRangeEnd(Math.max(1, Math.min(currentSurah.verses_count, Number(e.target.value) || 1)))}
                aria-label="Ayat akhir"
                className="w-16 min-h-[38px] rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-2 text-center font-mono-num"
              />
            </div>
          )}
        </div>
      </div>

      {/* Loading & Error States */}
      {loading ? (
        <div className="py-24 flex flex-col items-center justify-center gap-3 text-stone-500 dark:text-stone-400">
          <Loader2 className="w-7 h-7 animate-spin text-emerald-700 dark:text-emerald-400" />
          <p className="text-sm">Memuat teks Rasm Utsmani terverifikasi...</p>
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-200 dark:border-red-900 bg-red-50/70 dark:bg-red-950/30 p-6 text-center space-y-3">
          <p className="text-sm font-medium text-red-800 dark:text-red-300">{error}</p>
          <p className="text-xs text-stone-600 dark:text-stone-400">
            Surah Al-Fatihah, Al-Ikhlas, Al-Falaq, An-Nas, serta surah yang pernah dibuka tetap dapat diakses secara offline.
          </p>
          <button
            type="button"
            onClick={() => {
              setMode('ayah');
              setSurahId(1);
            }}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-emerald-800 text-white text-xs font-medium"
          >
            Buka Al-Fatihah (Offline)
          </button>
        </div>
      ) : (
        <>
          {/* Multi-Marker Pilihan Pengguna Bar */}
          {isCustomWaqafMode && (
            <div className="mb-4 rounded-xl border border-emerald-700/30 bg-emerald-50/80 dark:bg-emerald-950/30 px-4 py-3 text-xs text-emerald-950 dark:text-emerald-100 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex-1 min-w-[220px] leading-relaxed">
                <div className="font-semibold text-emerald-900 dark:text-emerald-200">
                  Mode Pengulangan Pilihan Pengguna (Multi-Tanda ·{' '}
                  {waqafRepeatCount === 0 ? '∞ Tanpa Batas' : `${waqafRepeatCount}×`} per pilihan)
                </div>
                {isMarkingCustomMode ? (
                  pendingCustomStart ? (
                    <p className="mt-0.5 text-amber-900 dark:text-amber-200 font-medium">
                      Mulai Pilihan #{getVerseCustomMarkers(pendingCustomStart.verseKey).length + 1} dipilih di Ayat{' '}
                      {pendingCustomStart.verseNumber} Kata {pendingCustomStart.wordPos} (
                      <span className="font-quran text-base mx-0.5">{pendingCustomStart.wordText}</span>) — sekarang ketuk
                      kata tempat <strong>BERHENTI</strong>.
                    </p>
                  ) : (
                    <p className="mt-0.5 text-emerald-900/80 dark:text-emerald-200/80">
                      Ketuk kata tempat <strong>MULAI</strong>, lalu ketuk kata tempat <strong>BERHENTI</strong>. Ulangi
                      langkah yang sama untuk menambah <strong>Pilihan 1, Pilihan 2, Pilihan 3</strong>, dst. dalam satu
                      ayat.
                    </p>
                  )
                ) : (
                  <p className="mt-0.5 text-stone-600 dark:text-stone-300">
                    Mode tandai dijeda (ketuk kata untuk melihat makna). Aktifkan kembali untuk menandai Pilihan 1, 2, 3...
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {pendingCustomStart && (
                  <button
                    type="button"
                    onClick={() => setPendingCustomStart(null)}
                    className="min-h-[34px] px-2.5 rounded-lg border border-amber-600/40 bg-white dark:bg-stone-900 text-amber-900 dark:text-amber-200 font-medium hover:bg-amber-50"
                  >
                    Batal Mulai
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setIsMarkingCustomMode((v) => !v);
                    setPendingCustomStart(null);
                  }}
                  className={`min-h-[34px] px-3 rounded-lg font-semibold transition-colors ${
                    isMarkingCustomMode
                      ? 'bg-emerald-800 text-white hover:bg-emerald-900'
                      : 'border border-emerald-700/50 bg-white dark:bg-stone-900 text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100'
                  }`}
                >
                  {isMarkingCustomMode ? 'Mode Tandai: Aktif' : 'Aktifkan Mode Tandai'}
                </button>
              </div>
            </div>
          )}

          {/* Maqra' Attribution Banner */}
          {mode === 'maqra' && (
            <div className="mb-4 rounded-xl border border-stone-200 dark:border-stone-800 bg-white/70 dark:bg-[#131C19] px-4 py-2.5 text-xs text-stone-600 dark:text-stone-400 flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong>Sistem Maqra' / Ruku' ('Ain):</strong> Berdasarkan pemetaan 556 Ruku' standar Quran Foundation (terpisah dari sistem 60 Hizb dan 240 Rub' Hizb).
              </span>
              <button
                type="button"
                onClick={() => setMode('range')}
                className="text-emerald-700 dark:text-emerald-400 font-medium hover:underline"
              >
                Gunakan Rentang Manual →
              </button>
            </div>
          )}

          {/* MODE 2: PER HALAMAN (MUSHAF MADINAH LINE-MAPPED 604 PAGES) */}
          {mode === 'page' && (
            <div
              onTouchStart={handlePageSwipeStart}
              onTouchEnd={handlePageSwipeEnd}
              className="mushaf-canvas rounded-2xl border border-[#D8CEB8] dark:border-stone-800 p-4 sm:p-8 shadow-xs transition-colors"
            >
              {/* Mushaf Top Running Header */}
              <div className="flex items-center justify-between text-xs text-stone-500 dark:text-stone-400 pb-3 mb-5 border-b border-[#E5DEC9] dark:border-stone-800">
                <span>
                  {displayedVerses[0] ? `Juz ${displayedVerses[0].juz_number}` : ''} ·{' '}
                  {displayedVerses[0] ? `Hizb ${displayedVerses[0].hizb_number}` : ''}
                </span>
                <span className="font-mono-num font-medium text-stone-700 dark:text-stone-300">
                  Halaman {pageNumber} / 604
                </span>
                <span>
                  {displayedVerses[0] ? getSurahById(displayedVerses[0].surahId).name_simple : ''}
                </span>
              </div>

              {/* Zoomable Mushaf Frame preserving verified line_number breaks */}
              <div
                className={`mx-auto ${isSpecialOpeningPage ? 'max-w-xl py-4 sm:py-8 px-4 sm:px-8 border border-[#C9A84C]/50 rounded-2xl' : 'max-w-3xl'}`}
                style={{
                  fontSize: `${Math.round((prefs.arabicFontSize * pageZoom) / 100)}px`,
                }}
              >
                <div className="space-y-3" dir="rtl">
                  {pageLines.map(({lineNumber, items}) => {
                    const surahStartItem = items.find((it) => it.isSurahStart);
                    const startSurah = surahStartItem ? getSurahById(surahStartItem.surahId) : null;

                    return (
                      <div key={lineNumber}>
                        {/* Surah Opening Header + Bismillah (respecting At-Taubah bismillah_pre=false) */}
                        {startSurah && (
                          <div className="my-4 text-center space-y-2" dir="rtl">
                            <div className="py-2 px-4 rounded-xl border border-[#C9A84C]/55 bg-[#F4ECD8]/70 dark:bg-emerald-950/35 text-emerald-950 dark:text-emerald-200">
                              <span className="font-quran text-xl sm:text-2xl">
                                سورة {startSurah.name_arabic}
                              </span>
                            </div>
                            {startSurah.bismillah_pre && (
                              <div className="font-quran text-2xl sm:text-3xl text-stone-900 dark:text-stone-100 py-1">
                                {BISMILLAH_UTHMANI}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Verified Mushaf Line */}
                        <div
                          className={`font-quran flex flex-wrap items-baseline ${
                            meaningFocusMode || prefs.showWordMeaningInline
                              ? 'leading-[2.1] justify-start gap-x-2.5 gap-y-3 py-1'
                              : isSpecialOpeningPage
                                ? 'leading-[2.25] justify-center gap-x-2.5'
                                : 'leading-[2.25] justify-between gap-x-1.5'
                          }`}
                        >
                          {items.map(({word, verse}) => {
                            const actualWords = verse.words.filter((w) => w.char_type_name === 'word');
                            const wIdx = actualWords.findIndex((w) => w.id === word.id && w.position === word.position);
                            const wordPosition = wIdx >= 0 ? wIdx + 1 : word.position;
                            const hidden = isWordHidden(verse, word, wIdx, actualWords.length);
                            const isPlayingThis = activePlayingVerseKey === verse.verse_key;
                            const isInActiveWaqafSegment =
                              activeWordRange?.verseKey === verse.verse_key &&
                              wordPosition >= activeWordRange.startWordPos &&
                              wordPosition <= activeWordRange.endWordPos;
                            const isSelectedWord =
                              selectedWord?.verse.verse_key === verse.verse_key &&
                              selectedWord?.wordPosition === wordPosition;
                            const showMeaningUnderWord = (meaningFocusMode || prefs.showWordMeaningInline) && !hidden;
                            const markerVis = getWordMarkerVisual(verse.verse_key, wordPosition);

                            if (word.char_type_name === 'end') {
                              return (
                                <button
                                  key={`${verse.verse_key}-${word.position}`}
                                  type="button"
                                  onClick={() => onPlaySingleVerse(verse)}
                                  title={`Putar ${verse.verse_key}`}
                                  className="inline-flex items-center justify-center text-[0.65em] text-[#9A7B2C] dark:text-[#D4AF37] hover:text-emerald-700 px-1"
                                >
                                  ۝{toArabicIndicDigits(verse.verse_number)}
                                </button>
                              );
                            }

                            return (
                              <button
                                key={`${verse.verse_key}-${word.position}`}
                                type="button"
                                onClick={() => handleWordClick(verse, word, hidden, wordPosition)}
                                className={`${
                                  showMeaningUnderWord || markerVis.badge
                                    ? 'inline-flex flex-col items-center rounded-lg px-1.5 py-0.5'
                                    : 'rounded-md px-0.5'
                                } transition-colors ${
                                  markerVis.isPendingStart
                                    ? 'bg-amber-500 text-white ring-2 ring-amber-700'
                                    : isSelectedWord
                                      ? 'ring-2 ring-emerald-600/80 bg-emerald-50/90 dark:bg-emerald-950/70 text-emerald-950 dark:text-emerald-100'
                                      : isInActiveWaqafSegment
                                        ? 'bg-amber-100/95 dark:bg-amber-900/50 text-emerald-950 dark:text-amber-100 ring-1 ring-amber-400/70'
                                        : markerVis.coveringIdx >= 0
                                          ? MARKER_WORD_STYLES[markerVis.coveringIdx % MARKER_WORD_STYLES.length]
                                          : isPlayingThis && !activeWordRange
                                            ? 'bg-emerald-100/90 dark:bg-emerald-900/50 text-emerald-950 dark:text-emerald-100'
                                            : 'hover:bg-stone-200/70 dark:hover:bg-stone-800/70'
                                } ${
                                  hidden
                                    ? 'text-transparent bg-stone-300/60 dark:bg-stone-700/60 select-none'
                                    : ''
                                }`}
                              >
                                {markerVis.badge && !hidden && (
                                  <span
                                    dir="ltr"
                                    className="font-sans text-[9px] font-bold leading-none mb-0.5 opacity-90"
                                  >
                                    {markerVis.badge}
                                  </span>
                                )}
                                <span>{word.text_uthmani}</span>
                                {showMeaningUnderWord && word.translation?.text && (
                                  <span
                                    dir="ltr"
                                    className="font-sans text-[11px] leading-tight text-stone-600 dark:text-stone-400 mt-0.5 font-normal max-w-[110px] text-center"
                                  >
                                    {word.translation.text}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Marked Custom Sequences on Current Page */}
              {displayedVerses.some((v) => getVerseCustomMarkers(v.verse_key).length > 0) && (
                <div className="mt-4 pt-4 border-t border-[#E5DEC9] dark:border-stone-800 space-y-2.5">
                  <div className="text-xs font-semibold text-emerald-900 dark:text-emerald-300">
                    Daftar Tanda Pilihan Pengguna pada Halaman Ini:
                  </div>
                  {displayedVerses.map((v) => {
                    const markers = getVerseCustomMarkers(v.verse_key);
                    if (markers.length === 0) return null;
                    return (
                      <div
                        key={v.verse_key}
                        className="rounded-xl border border-stone-200/90 dark:border-stone-800 bg-white/80 dark:bg-stone-900/60 p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-stone-700 dark:text-stone-300 mr-1">
                            Ayat {v.verse_number}:
                          </span>
                          {markers.map((m, idx) => (
                            <span
                              key={m.id}
                              className={`inline-flex items-center rounded-lg border text-[11px] overflow-hidden ${
                                MARKER_CHIP_STYLES[idx % MARKER_CHIP_STYLES.length]
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => onPlayCustomMarkerSequence?.(v, markers, idx)}
                                className="px-2 py-1 font-medium hover:opacity-80"
                              >
                                Pilihan {idx + 1} (Kata {m.startWordPos}–{m.endWordPos})
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateVerseCustomMarkers(
                                    v.verse_key,
                                    markers.filter((item) => item.id !== m.id),
                                  )
                                }
                                aria-label={`Hapus Pilihan ${idx + 1}`}
                                className="px-1.5 py-1 hover:text-red-600"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onPlayCustomMarkerSequence?.(v, markers, 0)}
                            className="min-h-[32px] px-2.5 rounded-lg bg-emerald-800 text-white text-[11px] font-semibold hover:bg-emerald-900 flex items-center gap-1"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            Putar 1–{markers.length} ({waqafRepeatCount === 0 ? '∞' : `${waqafRepeatCount}×`})
                          </button>
                          <button
                            type="button"
                            onClick={() => updateVerseCustomMarkers(v.verse_key, [])}
                            className="min-h-[32px] px-2 rounded-lg text-[11px] text-stone-500 hover:text-red-600"
                          >
                            Hapus
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Honest Layout Attribution Footer */}
              <div className="mt-6 pt-4 border-t border-[#E5DEC9] dark:border-stone-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-500 dark:text-stone-400">
                <span>
                  Pemetaan baris (1–15) terverifikasi Mushaf Madinah (Quran Foundation) · Font Amiri Quran Utsmani · Geser kanan/kiri untuk pindah halaman
                </span>
                <span>Ketuk kata untuk makna & audio</span>
              </div>
            </div>
          )}

          {/* MODE 5: PER BARIS (LINE-BY-LINE MEMORIZATION) */}
          {mode === 'line' && (
            <div className="mushaf-canvas rounded-2xl border border-[#D8CEB8] dark:border-stone-800 p-6 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5DEC9] dark:border-stone-800 pb-4">
                <div>
                  <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                    Hafalan Per Baris — Halaman {pageNumber}
                  </h2>
                  <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                    Baris ke-{activeLineIdx + 1} dari {pageLines.length} baris terverifikasi pada halaman ini
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveLineIdx((i) => Math.max(0, i - 1))}
                    disabled={activeLineIdx <= 0}
                    className="min-h-[40px] px-3 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-medium disabled:opacity-40"
                  >
                    Baris Sebelumnya
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveLineIdx((i) => Math.min(pageLines.length - 1, i + 1))}
                    disabled={activeLineIdx >= pageLines.length - 1}
                    className="min-h-[40px] px-3 rounded-lg bg-emerald-800 text-white text-xs font-medium disabled:opacity-40"
                  >
                    Baris Berikutnya
                  </button>
                </div>
              </div>

              {pageLines[activeLineIdx] && (
                <div className="py-8 px-4 rounded-2xl bg-white/70 dark:bg-stone-900/50 border border-stone-200/80 dark:border-stone-800 text-center space-y-6">
                  <div
                    dir="rtl"
                    className="font-quran leading-[2.3] flex flex-wrap justify-center gap-x-2"
                    style={{fontSize: `${prefs.arabicFontSize + 4}px`}}
                  >
                    {pageLines[activeLineIdx].items.map(({word, verse}) => {
                      const actualWords = verse.words.filter((w) => w.char_type_name === 'word');
                      const wIdx = actualWords.findIndex((w) => w.id === word.id && w.position === word.position);
                      const wordPosition = wIdx >= 0 ? wIdx + 1 : word.position;
                      const hidden = isWordHidden(verse, word, wIdx, actualWords.length);
                      const isSelectedWord =
                        selectedWord?.verse.verse_key === verse.verse_key &&
                        selectedWord?.wordPosition === wordPosition;
                      const isInActiveWaqafSegment =
                        activeWordRange?.verseKey === verse.verse_key &&
                        wordPosition >= activeWordRange.startWordPos &&
                        wordPosition <= activeWordRange.endWordPos;
                      const showMeaningUnderWord = (meaningFocusMode || prefs.showWordMeaningInline) && !hidden;
                      const markerVis = getWordMarkerVisual(verse.verse_key, wordPosition);
                      if (word.char_type_name === 'end') {
                        return (
                          <span key={`${verse.verse_key}-${word.position}`} className="text-[0.65em] text-[#9A7B2C]">
                            ۝{toArabicIndicDigits(verse.verse_number)}
                          </span>
                        );
                      }
                      return (
                        <button
                          key={`${verse.verse_key}-${word.position}`}
                          type="button"
                          onClick={() => handleWordClick(verse, word, hidden, wordPosition)}
                          className={`inline-flex flex-col items-center rounded-lg px-1.5 py-1 transition-colors ${
                            markerVis.isPendingStart
                              ? 'bg-amber-500 text-white ring-2 ring-amber-700'
                              : isSelectedWord
                                ? 'ring-2 ring-emerald-600/80 bg-emerald-50/90 dark:bg-emerald-950/70'
                                : isInActiveWaqafSegment
                                  ? 'bg-amber-100/95 dark:bg-amber-900/50 ring-1 ring-amber-400/70'
                                  : markerVis.coveringIdx >= 0
                                    ? MARKER_WORD_STYLES[markerVis.coveringIdx % MARKER_WORD_STYLES.length]
                                    : 'hover:bg-emerald-50/60 dark:hover:bg-emerald-950/40'
                          } ${
                            hidden ? 'text-transparent bg-stone-300/70 dark:bg-stone-700/70' : ''
                          }`}
                        >
                          {markerVis.badge && !hidden && (
                            <span
                              dir="ltr"
                              className="font-sans text-[9px] font-bold leading-none mb-0.5 opacity-90"
                            >
                              {markerVis.badge}
                            </span>
                          )}
                          <span>{word.text_uthmani}</span>
                          {showMeaningUnderWord && word.translation?.text && (
                            <span
                              dir="ltr"
                              className="font-sans text-[11px] leading-tight text-stone-600 dark:text-stone-400 mt-0.5 font-normal"
                            >
                              {word.translation.text}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Line-level Play Verses */}
                  <div className="flex items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        const uniqueVerses = Array.from(
                          new Map(pageLines[activeLineIdx].items.map((it) => [it.verse.verse_key, it.verse])).values(),
                        );
                        onPlayVerses(uniqueVerses);
                      }}
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-800 text-white text-xs font-medium flex items-center gap-2"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      Putar Ayat pada Baris Ini
                    </button>
                  </div>
                </div>
              )}

              {/* Line Strip Selector */}
              <div className="flex flex-wrap gap-1.5">
                {pageLines.map((ln, idx) => (
                  <button
                    key={ln.lineNumber}
                    type="button"
                    onClick={() => setActiveLineIdx(idx)}
                    className={`min-h-[36px] min-w-[44px] px-2.5 rounded-lg text-xs font-mono-num font-medium ${
                      idx === activeLineIdx
                        ? 'bg-emerald-800 text-white'
                        : 'bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-400'
                    }`}
                  >
                    B{ln.lineNumber}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* MODES 1, 3, 4, 6: VERSE-BY-VERSE READING & MEMORIZATION */}
          {mode !== 'page' && mode !== 'line' && (
            <div className="space-y-4">
              {/* Surah Header & Bismillah (Strictly honoring bismillah_pre=false for Al-Fatihah & At-Taubah) */}
              {(mode === 'ayah' || mode === 'range') && (
                <div className="mushaf-canvas rounded-2xl border border-[#D8CEB8] dark:border-stone-800 p-6 text-center space-y-2">
                  <div className="font-quran text-3xl text-emerald-900 dark:text-emerald-300">
                    سورة {currentSurah.name_arabic}
                  </div>
                  <div className="text-base font-semibold text-stone-900 dark:text-stone-100">
                    {currentSurah.name_simple} — {currentSurah.translated_name_id}
                  </div>
                  <div className="text-xs text-stone-500 dark:text-stone-400">
                    {currentSurah.revelation_place === 'makkah' ? 'Makkiyah' : 'Madaniyah'} ·{' '}
                    {currentSurah.verses_count} Ayat · Halaman {currentSurah.pages[0]}–{currentSurah.pages[1]}
                  </div>
                  {currentSurah.bismillah_pre && (
                    <div className="pt-3 font-quran text-2xl sm:text-3xl text-stone-900 dark:text-stone-100">
                      {BISMILLAH_UTHMANI}
                    </div>
                  )}
                  {currentSurah.id === 9 && (
                    <p className="pt-1 text-xs text-stone-500 dark:text-stone-400">
                      Surah At-Taubah diawali tanpa Basmallah sesuai riwayat Mushaf Madinah.
                    </p>
                  )}
                </div>
              )}

              {/* Verse Cards (progressively windowed + content-visibility for smooth mobile scrolling) */}
              {renderedVerses.map((verse, idx) => {
                const isPlayingThis = activePlayingVerseKey === verse.verse_key;
                const isBookmarked = bookmarkedKeys.has(verse.verse_key);
                const isDifficult = difficultKeys.has(verse.verse_key);
                const actualWords = verse.words.filter((w) => w.char_type_name === 'word');
                const surahMeta = getSurahById(verse.surahId);
                const prevVerse = idx > 0 ? displayedVerses[idx - 1] : null;

                return (
                  <article
                    key={verse.verse_key}
                    className={`mushaf-canvas verse-card-cv rounded-2xl border p-5 sm:p-6 transition-colors ${
                      isPlayingThis
                        ? 'border-emerald-700 ring-1 ring-emerald-700/30 dark:border-emerald-500'
                        : 'border-stone-200/90 dark:border-stone-800'
                    }`}
                  >
                    {/* Verse Metadata & Actions Header */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-stone-200/70 dark:border-stone-800/80">
                      <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
                        <span className="font-mono-num font-semibold text-emerald-800 dark:text-emerald-400">
                          {verse.verse_key}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{surahMeta.name_simple}</span>
                        <span aria-hidden="true">·</span>
                        <span>Hal. {verse.page_number}</span>
                        <span aria-hidden="true">·</span>
                        <span>Juz {verse.juz_number}</span>
                        {verse.sajdah_number !== null && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-amber-800 dark:text-amber-300">
                              Ayat Sajdah ۩
                            </span>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onPlaySingleVerse(verse)}
                          aria-label={`Putar ayat ${verse.verse_key}`}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-stone-600 dark:text-stone-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 hover:text-emerald-800 dark:hover:text-emerald-300"
                        >
                          <Play className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleBookmark(verse)}
                          aria-label={`Bookmark ayat ${verse.verse_key}`}
                          className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg ${
                            isBookmarked
                              ? 'text-emerald-800 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50'
                              : 'text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800'
                          }`}
                        >
                          {isBookmarked ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleDifficult(verse)}
                          aria-label={`Tandai ayat sulit ${verse.verse_key}`}
                          title="Tandai ayat sulit untuk pengulangan khusus"
                          className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg ${
                            isDifficult
                              ? 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50'
                              : 'text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800'
                          }`}
                        >
                          <AlertTriangle className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setTafsirVerse(verse)}
                          className="min-h-[38px] px-2.5 rounded-lg text-xs font-medium text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                        >
                          Tafsir
                        </button>
                        <button
                          type="button"
                          onClick={() => onAddTargetFromVerse(verse)}
                          aria-label={`Tambahkan ${verse.verse_key} ke target hafalan`}
                          title="Tambahkan ke target hafalan"
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-stone-500 hover:text-emerald-800 hover:bg-stone-100 dark:hover:bg-stone-800"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Sambung Ayat Prompt Hint */}
                    {memoMode === 'sambung_ayat' && prevVerse && (
                      <div className="mt-3 text-right text-xs text-stone-500 dark:text-stone-400">
                        <span>Akhir ayat sebelumnya: </span>
                        <span className="font-quran text-lg text-emerald-800 dark:text-emerald-400 mr-1">
                          ...{' '}
                          {prevVerse.words
                            .filter((w) => w.char_type_name === 'word')
                            .slice(-2)
                            .map((w) => w.text_uthmani)
                            .join(' ')}
                        </span>
                      </div>
                    )}

                    {/* Arabic Uthmani Words (Interactive tap for meaning & reveal) */}
                    <div
                      dir="rtl"
                      className="font-quran mt-5 leading-[2.35] flex flex-wrap gap-x-2 gap-y-2 items-baseline"
                      style={{fontSize: `${prefs.arabicFontSize}px`}}
                    >
                      {verse.words.map((word) => {
                        if (word.char_type_name === 'end') {
                          return (
                            <span
                              key={word.id}
                              className="text-[0.65em] text-[#9A7B2C] dark:text-[#D4AF37] select-none px-1"
                            >
                              ۝{toArabicIndicDigits(verse.verse_number)}
                            </span>
                          );
                        }
                        const wIdx = actualWords.findIndex((w) => w.id === word.id && w.position === word.position);
                        const wordPosition = wIdx >= 0 ? wIdx + 1 : word.position;
                        const hidden = isWordHidden(verse, word, wIdx, actualWords.length);
                        const isSelectedWord =
                          selectedWord?.verse.verse_key === verse.verse_key &&
                          selectedWord?.wordPosition === wordPosition;
                        const isInActiveWaqafSegment =
                          activeWordRange?.verseKey === verse.verse_key &&
                          wordPosition >= activeWordRange.startWordPos &&
                          wordPosition <= activeWordRange.endWordPos;
                        const markerVis = getWordMarkerVisual(verse.verse_key, wordPosition);

                        return (
                          <button
                            key={word.id}
                            type="button"
                            onClick={() => handleWordClick(verse, word, hidden, wordPosition)}
                            className={`inline-flex flex-col items-center rounded-lg px-1.5 py-0.5 transition-colors ${
                              hidden
                                ? 'bg-stone-200/80 dark:bg-stone-800 text-transparent select-none hover:bg-stone-300/80'
                                : markerVis.isPendingStart
                                  ? 'bg-amber-500 text-white ring-2 ring-amber-700'
                                  : isSelectedWord
                                    ? 'ring-2 ring-emerald-600/80 bg-emerald-50/90 dark:bg-emerald-950/70'
                                    : isInActiveWaqafSegment
                                      ? 'bg-amber-100/95 dark:bg-amber-900/50 ring-1 ring-amber-400/70'
                                      : markerVis.coveringIdx >= 0
                                        ? MARKER_WORD_STYLES[markerVis.coveringIdx % MARKER_WORD_STYLES.length]
                                        : 'hover:bg-emerald-50 dark:hover:bg-emerald-950/50'
                            }`}
                          >
                            {markerVis.badge && !hidden && (
                              <span
                                dir="ltr"
                                className="font-sans text-[9px] font-bold leading-none mb-0.5 opacity-90"
                              >
                                {markerVis.badge}
                              </span>
                            )}
                            <span>{word.text_uthmani}</span>
                            {(prefs.showWordMeaningInline || meaningFocusMode) && !hidden && word.translation?.text && (
                              <span
                                dir="ltr"
                                className="font-sans text-[11px] leading-tight text-stone-500 dark:text-stone-400 mt-0.5 font-normal"
                              >
                                {word.translation.text}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {/* Per-Verse Custom Multi-Marker Strip (Pilihan 1, Pilihan 2, Pilihan 3...) */}
                    {getVerseCustomMarkers(verse.verse_key).length > 0 && (() => {
                      const verseMarkers = getVerseCustomMarkers(verse.verse_key);
                      return (
                        <div className="mt-4 pt-3 border-t border-stone-200/80 dark:border-stone-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {verseMarkers.map((m, idx) => (
                              <span
                                key={m.id}
                                className={`inline-flex items-center rounded-lg border text-[11px] overflow-hidden ${
                                  MARKER_CHIP_STYLES[idx % MARKER_CHIP_STYLES.length]
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => onPlayCustomMarkerSequence?.(verse, verseMarkers, idx)}
                                  className="px-2 py-1 font-semibold hover:opacity-80"
                                  title={`Putar mulai Pilihan ${idx + 1} sampai Pilihan ${verseMarkers.length} tanpa mengulang tanda sebelumnya`}
                                >
                                  Pilihan {idx + 1} (Kata {m.startWordPos}–{m.endWordPos})
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateVerseCustomMarkers(
                                      verse.verse_key,
                                      verseMarkers.filter((item) => item.id !== m.id),
                                    )
                                  }
                                  aria-label={`Hapus Pilihan ${idx + 1}`}
                                  className="px-1.5 py-1 hover:text-red-600"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </span>
                            ))}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onPlayCustomMarkerSequence?.(verse, verseMarkers, 0)}
                              className="min-h-[34px] px-3 rounded-lg bg-emerald-800 text-white text-[11px] font-semibold hover:bg-emerald-900 flex items-center gap-1.5"
                            >
                              <Play className="w-3 h-3 fill-current" />
                              Putar Pilihan 1–{verseMarkers.length} (
                              {waqafRepeatCount === 0 ? '∞' : `${waqafRepeatCount}×`})
                            </button>
                            <button
                              type="button"
                              onClick={() => updateVerseCustomMarkers(verse.verse_key, [])}
                              className="min-h-[34px] px-2 rounded-lg text-[11px] text-stone-500 hover:text-red-600"
                            >
                              Hapus Semua
                            </button>
                          </div>
                        </div>
                      );
                    })()}

                    {/* Word-by-word progressive reveal button */}
                    {memoMode === 'word_by_word' && (
                      <div className="mt-4 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setWordStepCount((prev) => ({
                              ...prev,
                              [verse.verse_key]: Math.min(actualWords.length, (prev[verse.verse_key] ?? 1) + 1),
                            }))
                          }
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-800 text-white text-xs font-medium flex items-center gap-1.5"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Tampilkan Kata Berikutnya ({Math.min(actualWords.length, wordStepCount[verse.verse_key] ?? 1)}/
                          {actualWords.length})
                        </button>
                      </div>
                    )}

                    {/* Translation */}
                    {prefs.showTranslation && verse.translations[0] && (
                      <p
                        className="mt-5 font-editorial text-stone-700 dark:text-stone-300 leading-relaxed"
                        style={{fontSize: `${prefs.translationFontSize}px`}}
                      >
                        {verse.translations[0].text}
                      </p>
                    )}

                    {/* Mode Hafalan dengan Makna extra context */}
                    {meaningFocusMode && (
                      <div className="mt-4 pt-3 border-t border-stone-200/70 dark:border-stone-800 text-xs text-stone-600 dark:text-stone-400 space-y-1.5">
                        <div className="font-semibold text-emerald-800 dark:text-emerald-400">
                          Kata Kunci Ayat:
                        </div>
                        <div className="flex flex-wrap gap-x-4 gap-y-1">
                          {actualWords.slice(0, 6).map((w) => (
                            <span key={w.id}>
                              <strong className="font-quran text-base text-stone-900 dark:text-stone-100 ml-1">
                                {w.text_uthmani}
                              </strong>{' '}
                              = {w.translation?.text || '—'}
                            </span>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => setTafsirVerse(verse)}
                          className="text-emerald-700 dark:text-emerald-400 font-medium hover:underline"
                        >
                          Lihat hubungan makna & tafsir terverifikasi →
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}

              {/* Seamless Auto-Load Sentinel + Manual Expand for Long Surahs */}
              {visibleVerseCount < displayedVerses.length && (
                <div
                  ref={loadMoreVersesRef}
                  className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white/80 dark:bg-[#131C19] p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <span className="text-xs text-stone-600 dark:text-stone-400">
                    Menampilkan <strong className="font-mono-num">{renderedVerses.length}</strong> dari{' '}
                    <strong className="font-mono-num">{displayedVerses.length}</strong> ayat (muat otomatis saat gulir)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setVisibleVerseCount((c) => Math.min(displayedVerses.length, c + VERSE_BATCH_SIZE))
                      }
                      className="min-h-[38px] px-3.5 rounded-xl bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900"
                    >
                      Tampilkan +25 Ayat
                    </button>
                    <button
                      type="button"
                      onClick={() => setVisibleVerseCount(displayedVerses.length)}
                      className="min-h-[38px] px-3.5 rounded-xl border border-stone-300 dark:border-stone-700 text-xs font-medium text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                    >
                      Tampilkan Semua
                    </button>
                  </div>
                </div>
              )}

              {/* Surah Prev/Next Footer */}
              {mode === 'ayah' && (
                <div className="flex items-center justify-between pt-4">
                  <button
                    type="button"
                    disabled={surahId <= 1}
                    onClick={() => setSurahId((s) => Math.max(1, s - 1))}
                    className="min-h-[44px] px-4 rounded-xl border border-stone-300 dark:border-stone-700 text-xs font-medium disabled:opacity-40"
                  >
                    ← Surah Sebelumnya
                  </button>
                  <button
                    type="button"
                    disabled={surahId >= 114}
                    onClick={() => setSurahId((s) => Math.min(114, s + 1))}
                    className="min-h-[44px] px-4 rounded-xl bg-emerald-800 text-white text-xs font-medium disabled:opacity-40"
                  >
                    Surah Berikutnya →
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Word Meaning Popover Modal */}
      {selectedWord && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-4"
          onClick={() => {
            stopWordAudio();
            setSelectedWord(null);
          }}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#131C19] border border-stone-200 dark:border-stone-800 p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-mono-num text-stone-500 dark:text-stone-400">
                QS. {getSurahById(selectedWord.verse.surahId).name_simple} {selectedWord.verse.verse_key} · Kata ke-
                {selectedWord.wordPosition}
              </span>
              <button
                type="button"
                onClick={() => {
                  stopWordAudio();
                  setSelectedWord(null);
                }}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-center space-y-2 py-2">
              <div className="font-quran text-4xl text-stone-900 dark:text-stone-100">
                {selectedWord.word.text_uthmani}
              </div>
              {selectedWord.word.transliteration?.text && (
                <div className="text-xs italic text-stone-500 dark:text-stone-400">
                  {selectedWord.word.transliteration.text}
                </div>
              )}
              <div className="text-base font-semibold text-emerald-800 dark:text-emerald-400">
                {selectedWord.word.translation?.text || 'Makna kata belum tersedia (unduh paket makna per kata)'}
              </div>
              <div className="text-[11px] text-stone-500 dark:text-stone-400">
                Halaman {selectedWord.word.page_number} · Baris {selectedWord.word.line_number}
              </div>
            </div>
            {buildWordAudioUrl(
              selectedWord.word.audio_url,
              selectedWord.verse.verse_key,
              selectedWord.wordPosition,
              selectedWord.word.location,
            ) && (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => playWordAudio(selectedWord.verse, selectedWord.word, selectedWord.wordPosition)}
                  className="w-full min-h-[44px] rounded-xl bg-emerald-800 text-white text-xs font-semibold flex items-center justify-center gap-2 hover:bg-emerald-900"
                >
                  <Volume2 className={`w-4 h-4 ${wordAudioStatus === 'playing' ? 'animate-pulse' : ''}`} />
                  {wordAudioStatus === 'playing' ? 'Memutar Pelafalan Kata...' : 'Putar Pelafalan Kata'}
                </button>
                {wordAudioStatus === 'error' && (
                  <p className="text-[11px] text-center text-amber-700 dark:text-amber-300">
                    Audio pelafalan kata membutuhkan koneksi internet saat belum tersimpan di cache browser.
                  </p>
                )}
              </div>
            )}
            {(onPlayCustomMarkerSequence || onPlayCustomWordSegment) && (() => {
              const targetVerse = selectedWord.verse;
              const targetPos = selectedWord.wordPosition;
              const existing = getVerseCustomMarkers(targetVerse.verse_key);
              const nextNum = existing.length + 1;
              const hasPendingSameVerse = pendingCustomStart?.verseKey === targetVerse.verse_key;

              return (
                <div className="space-y-2 pt-1 border-t border-stone-200 dark:border-stone-800">
                  <button
                    type="button"
                    onClick={() => {
                      stopWordAudio();
                      setPendingCustomStart({
                        verseKey: targetVerse.verse_key,
                        verseNumber: targetVerse.verse_number,
                        wordPos: targetPos,
                        wordText: selectedWord.word.text_uthmani,
                      });
                      if (!isCustomWaqafMode) {
                        onUpdatePrefs({
                          defaultTikrar: {...prefs.defaultTikrar, waqafMode: 'custom'},
                        });
                      }
                      setIsMarkingCustomMode(true);
                      setSelectedWord(null);
                      showToast(
                        `Mulai Pilihan #${nextNum} di Kata ${targetPos}. Sekarang ketuk kata tempat BERHENTI pada ayat ini.`,
                      );
                    }}
                    className="w-full min-h-[40px] rounded-xl border border-amber-600/40 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 text-xs font-semibold flex items-center justify-center gap-2 hover:bg-amber-100 dark:hover:bg-amber-900/50"
                  >
                    <Repeat className="w-4 h-4" />
                    Jadikan Titik Mulai Pilihan #{nextNum}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const startPos = hasPendingSameVerse
                        ? Math.min(pendingCustomStart!.wordPos, targetPos)
                        : 1;
                      const endPos = hasPendingSameVerse
                        ? Math.max(pendingCustomStart!.wordPos, targetPos)
                        : targetPos;
                      const newMarker: CustomTikrarMarker = {
                        id: `cm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                        startWordPos: startPos,
                        endWordPos: endPos,
                      };
                      const nextList = [...existing, newMarker];
                      updateVerseCustomMarkers(targetVerse.verse_key, nextList);
                      setPendingCustomStart(null);
                      stopWordAudio();
                      setSelectedWord(null);
                      if (onPlayCustomMarkerSequence) {
                        onPlayCustomMarkerSequence(targetVerse, nextList, nextList.length - 1);
                      } else {
                        onPlayCustomWordSegment?.(targetVerse, startPos, endPos);
                      }
                    }}
                    className="w-full min-h-[42px] rounded-xl border border-emerald-700/40 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 text-xs font-semibold flex items-center justify-center gap-2 hover:bg-emerald-100 dark:hover:bg-emerald-900/60"
                  >
                    <Repeat className="w-4 h-4" />
                    {hasPendingSameVerse
                      ? `Tandai Berhenti Pilihan #${nextNum} (Kata ${Math.min(pendingCustomStart!.wordPos, targetPos)}–${Math.max(pendingCustomStart!.wordPos, targetPos)})`
                      : `Tandai Berhenti Pilihan #${nextNum} (Kata 1–${targetPos})`}
                  </button>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Verified Tafsir Modal */}
      {tafsirVerse && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
          onClick={() => setTafsirVerse(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131C19] border border-stone-200 dark:border-stone-800 p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-4">
              <div>
                <h3 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                  Tafsir QS. {getSurahById(tafsirVerse.surahId).name_simple} : {tafsirVerse.verse_number}
                </h3>
                <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                  Sumber kitab tafsir terverifikasi (dipisahkan dari terjemahan ayat)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTafsirVerse(null)}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-xl bg-stone-50 dark:bg-stone-900/60 p-4 space-y-2">
              <div className="font-quran text-2xl text-right leading-[2.2] text-stone-900 dark:text-stone-100">
                {tafsirVerse.text_uthmani}
              </div>
              {tafsirVerse.translations[0] && (
                <p className="text-xs font-editorial text-stone-600 dark:text-stone-300">
                  <strong>Terjemahan:</strong> {tafsirVerse.translations[0].text}
                </p>
              )}
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="tafsir-source-select" className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5">
                  Pilih Kitab Tafsir:
                </label>
                <select
                  id="tafsir-source-select"
                  value={tafsirSourceId}
                  onChange={(e) => {
                    const nextId = Number(e.target.value);
                    setTafsirSourceId(nextId);
                    setShowRawUnvocalized(false);
                    const nextSource = VERIFIED_TAFSIRS.find((t) => t.id === nextId);
                    if (nextSource?.language === 'en' && tafsirViewTab === 'ar') {
                      setTafsirViewTab('all');
                    }
                  }}
                  className="w-full min-h-[42px] rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 text-xs"
                >
                  {VERIFIED_TAFSIRS.map((tf) => (
                    <option key={tf.id} value={tf.id}>
                      {tf.name} {tf.arabicName ? `(${tf.arabicName}) ` : ''}— {tf.author}
                    </option>
                  ))}
                </select>
              </div>

              {/* Language & Harakat Display Tabs */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900/60 p-1">
                  {(
                    [
                      {id: 'all', label: 'Lengkap'},
                      {id: 'ar', label: 'Arab Berharakat'},
                      {id: 'id', label: 'Indonesia'},
                      {id: 'en', label: 'English'},
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setTafsirViewTab(tab.id)}
                      className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                        tafsirViewTab === tab.id
                          ? 'bg-emerald-800 text-white dark:bg-emerald-700'
                          : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {tafsirBundle?.sourceLanguage === 'ar' && tafsirBundle.vocalizedArabic && (
                  <button
                    type="button"
                    onClick={() => setShowRawUnvocalized((v) => !v)}
                    className="min-h-[34px] px-3 rounded-lg border border-stone-300 dark:border-stone-700 text-[11px] font-medium text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                  >
                    {showRawUnvocalized ? 'Tampilkan Berharakat' : 'Bandingkan Teks Asli'}
                  </button>
                )}
              </div>
            </div>

            {tafsirEnhancing && (
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 px-3.5 py-2.5 flex items-center gap-2 text-xs text-emerald-900 dark:text-emerald-200">
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                <span>
                  Menyusun harakat Nahwu/Sharaf serta terjemahan Bahasa Indonesia &amp; Inggris...
                </span>
              </div>
            )}

            {tafsirEnhanceError && (
              <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
                <span>{tafsirEnhanceError}</span>
                <button
                  type="button"
                  onClick={() => setTafsirRetryNonce((n) => n + 1)}
                  className="px-3 py-1 rounded-lg bg-amber-800 text-white font-semibold hover:bg-amber-900"
                >
                  Coba Lagi
                </button>
              </div>
            )}

            <div className="min-h-[140px] space-y-5 pt-1">
              {tafsirLoading ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs text-stone-500">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Memuat naskah kitab tafsir...
                </div>
              ) : tafsirError ? (
                <p className="text-xs text-red-700 dark:text-red-300">{tafsirError}</p>
              ) : tafsirBundle ? (
                <>
                  {/* 1. Arabic Vocalized (Nahwu & Sharaf) Section */}
                  {tafsirBundle.sourceLanguage === 'ar' && (tafsirViewTab === 'all' || tafsirViewTab === 'ar') && (
                    <div className="rounded-2xl border mushaf-canvas p-4 sm:p-5 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200/70 dark:border-stone-800 pb-2">
                        <span className="text-xs font-bold text-emerald-900 dark:text-emerald-300">
                          {showRawUnvocalized
                            ? 'Naskah Arab Asli (Tanpa Harakat Tambahan)'
                            : tafsirBundle.vocalizedArabic
                              ? 'Naskah Arab Berharakat (Nahwu & Sharaf)'
                              : 'Naskah Arab Kitab Tafsir'}
                        </span>
                        {tafsirBundle.vocalizedArabic && !showRawUnvocalized && (
                          <span className="text-[11px] text-stone-500 dark:text-stone-400">
                            Tashkil Lengkap
                          </span>
                        )}
                      </div>
                      <div
                        dir="rtl"
                        className="font-quran text-xl sm:text-2xl leading-[2.35] whitespace-pre-line"
                      >
                        {showRawUnvocalized
                          ? tafsirBundle.rawText
                          : tafsirBundle.vocalizedArabic || tafsirBundle.rawText}
                      </div>
                    </div>
                  )}

                  {/* 2. Indonesian Translation Section */}
                  {(tafsirViewTab === 'all' || tafsirViewTab === 'id') && (
                    <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-900/40 p-4 sm:p-5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200/70 dark:border-stone-800 pb-2">
                        <span className="text-xs font-bold text-emerald-900 dark:text-emerald-300">
                          Terjemahan Bahasa Indonesia
                        </span>
                        {tafsirBundle.translationIdSource && (
                          <span className="text-[11px] text-stone-500 dark:text-stone-400">
                            {tafsirBundle.translationIdSource}
                          </span>
                        )}
                      </div>
                      {tafsirBundle.translationId ? (
                        <p className="text-sm font-editorial leading-relaxed text-stone-800 dark:text-stone-200 whitespace-pre-line">
                          {tafsirBundle.translationId}
                        </p>
                      ) : tafsirEnhancing ? (
                        <p className="text-xs text-stone-500 italic">
                          Sedang menerjemahkan ke Bahasa Indonesia...
                        </p>
                      ) : (
                        <p className="text-xs text-stone-500">
                          Terjemahan Bahasa Indonesia belum tersedia. Tekan Coba Lagi jika sedang online.
                        </p>
                      )}
                    </div>
                  )}

                  {/* 3. English Translation Section */}
                  {(tafsirViewTab === 'all' || tafsirViewTab === 'en') && (
                    <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-900/40 p-4 sm:p-5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200/70 dark:border-stone-800 pb-2">
                        <span className="text-xs font-bold text-emerald-900 dark:text-emerald-300">
                          English Translation
                        </span>
                        {tafsirBundle.translationEnSource && (
                          <span className="text-[11px] text-stone-500 dark:text-stone-400">
                            {tafsirBundle.translationEnSource}
                          </span>
                        )}
                      </div>
                      {tafsirBundle.translationEn ? (
                        <p className="text-sm leading-relaxed text-stone-800 dark:text-stone-200 whitespace-pre-line">
                          {tafsirBundle.translationEn}
                        </p>
                      ) : tafsirEnhancing ? (
                        <p className="text-xs text-stone-500 italic">
                          Preparing English translation...
                        </p>
                      ) : (
                        <p className="text-xs text-stone-500">
                          English translation is not yet loaded.
                        </p>
                      )}
                    </div>
                  )}

                  {tafsirBundle.partialNotice && (
                    <p className="text-[11px] text-stone-500 dark:text-stone-400">
                      Catatan: Karena naskah kitab tafsir untuk ayat ini sangat panjang, harakat dan terjemahan mencakup bagian utama kitab; gunakan tombol &ldquo;Bandingkan Teks Asli&rdquo; untuk membaca keseluruhan teks Arab asli.
                    </p>
                  )}
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {/* Surah / Juz / Search Navigator Modal */}
      {showNavigator && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
          onClick={() => setShowNavigator(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131C19] border border-stone-200 dark:border-stone-800 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-stone-200 dark:border-stone-800 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                  Indeks 114 Surah & 30 Juz
                </h3>
                <button
                  type="button"
                  onClick={() => setShowNavigator(false)}
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="relative">
                <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={navSearch}
                  onChange={(e) => setNavSearch(e.target.value)}
                  placeholder="Cari nama surah, nomor, teks Arab, atau terjemahan..."
                  className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-sm"
                />
              </div>
            </div>

            <div className="overflow-y-auto p-4 space-y-5 flex-1">
              {/* Quick Juz Grid */}
              {!navSearch.trim() && (
                <div>
                  <div className="text-xs font-semibold text-stone-500 dark:text-stone-400 mb-2">
                    Lompat Cepat ke Juz (1–30)
                  </div>
                  <div className="grid grid-cols-6 sm:grid-cols-10 gap-1.5">
                    {JUZS.map((j) => (
                      <button
                        key={j.juz_number}
                        type="button"
                        onClick={() => {
                          setMode('juz_surah');
                          setDivisionKind('juz');
                          setDivisionNumber(j.juz_number);
                          setShowNavigator(false);
                        }}
                        className="min-h-[38px] rounded-lg border border-stone-200 dark:border-stone-800 text-xs font-mono-num font-medium hover:border-emerald-700 hover:text-emerald-800 dark:hover:text-emerald-400"
                      >
                        J{j.juz_number}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Matching Cached Verses */}
              {searchResults.verses.length > 0 && (
                <div>
                  <div className="text-xs font-semibold text-stone-500 dark:text-stone-400 mb-2">
                    Ayat Ditemukan (Tersimpan Lokal)
                  </div>
                  <div className="space-y-2">
                    {searchResults.verses.map((v) => (
                      <button
                        key={v.verse_key}
                        type="button"
                        onClick={() => {
                          setSurahId(v.surahId);
                          setMode('ayah');
                          setShowNavigator(false);
                        }}
                        className="w-full text-left rounded-xl border border-stone-200 dark:border-stone-800 p-3 hover:border-emerald-700"
                      >
                        <div className="text-xs font-semibold text-emerald-800 dark:text-emerald-400">
                          QS. {getSurahById(v.surahId).name_simple} : {v.verse_number}
                        </div>
                        <div className="font-quran text-xl text-right mt-1 truncate">
                          {v.text_uthmani}
                        </div>
                        <div className="text-xs text-stone-500 truncate mt-1">
                          {v.translations[0]?.text}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 114 Surahs List */}
              <div>
                <div className="text-xs font-semibold text-stone-500 dark:text-stone-400 mb-2">
                  Daftar Surah ({searchResults.surahs.length})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {searchResults.surahs.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setSurahId(s.id);
                        setPageNumber(s.pages[0]);
                        setJumpPageInput(String(s.pages[0]));
                        if (mode !== 'page' && mode !== 'line') setMode('ayah');
                        setShowNavigator(false);
                      }}
                      className={`min-h-[58px] flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                        s.id === surahId
                          ? 'border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/40'
                          : 'border-stone-200 dark:border-stone-800 hover:border-emerald-700/50'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-8 h-8 rounded-lg bg-stone-100 dark:bg-stone-800 flex items-center justify-center text-xs font-mono-num font-semibold text-stone-700 dark:text-stone-300 shrink-0">
                          {s.id}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">
                            {s.name_simple}
                          </div>
                          <div className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                            {s.translated_name_id} · {s.verses_count} ayat · Hal. {s.pages[0]}
                          </div>
                        </div>
                      </div>
                      <span className="font-quran text-xl text-stone-800 dark:text-stone-200 shrink-0">
                        {s.name_arabic}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
