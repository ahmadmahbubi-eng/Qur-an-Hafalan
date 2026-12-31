import 'dotenv/config';
import compression from 'compression';
import express, {type Request, type Response} from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {GoogleGenAI} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Shared server-side Gemini client (API key stays strictly on the server)
let geminiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
    });
  }
  return geminiClient;
}

// Dedicated v1beta client required for gemini-3.5-transcribe audio transcription
let audioGeminiClient: GoogleGenAI | null = null;
function getAudioGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!audioGeminiClient) {
    audioGeminiClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
    });
  }
  return audioGeminiClient;
}

interface EnhancedTafsirPayload {
  vocalizedArabic?: string;
  indonesian?: string;
  english?: string;
  partialNotice?: boolean;
}

// Lightweight in-memory LRU cache to avoid redundant upstream API calls
const MAX_CACHE_ENTRIES = 300;
const enhanceCache = new Map<string, EnhancedTafsirPayload>();

function cacheGet(key: string): EnhancedTafsirPayload | undefined {
  const val = enhanceCache.get(key);
  if (!val) return undefined;
  enhanceCache.delete(key);
  enhanceCache.set(key, val);
  return val;
}

function cacheSet(key: string, val: EnhancedTafsirPayload): void {
  if (enhanceCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = enhanceCache.keys().next().value;
    if (oldest) enhanceCache.delete(oldest);
  }
  enhanceCache.set(key, val);
}

function splitTextIntoChunks(text: string, maxChunkLen = 2400, maxChunks = 4): {chunks: string[]; truncated: boolean} {
  const cleaned = text.trim();
  if (cleaned.length <= maxChunkLen) {
    return {chunks: [cleaned], truncated: false};
  }

  const paragraphs = cleaned.split(/\n+/).filter((p) => p.trim().length > 0);
  const chunks: string[] = [];
  let current = '';

  for (const para of paragraphs) {
    if (current.length + para.length + 1 <= maxChunkLen) {
      current = current ? `${current}\n${para}` : para;
    } else {
      if (current) {
        chunks.push(current);
        if (chunks.length >= maxChunks) {
          return {chunks, truncated: true};
        }
      }
      if (para.length > maxChunkLen) {
        // Split long paragraph on sentence boundaries (period / Arabic comma)
        const sentences = para.split(/(?<=[.۔؟!،])\s+/);
        let sub = '';
        for (const s of sentences) {
          if (sub.length + s.length + 1 <= maxChunkLen) {
            sub = sub ? `${sub} ${s}` : s;
          } else {
            if (sub) {
              chunks.push(sub);
              if (chunks.length >= maxChunks) {
                return {chunks, truncated: true};
              }
            }
            sub = s.slice(0, maxChunkLen);
          }
        }
        current = sub;
      } else {
        current = para;
      }
    }
  }

  if (current && chunks.length < maxChunks) {
    chunks.push(current);
  }

  return {chunks, truncated: false};
}

function parseEnhancedJson(rawOutput: string): {
  vocalizedArabic?: string;
  indonesian?: string;
  english?: string;
} {
  const trimmed = rawOutput.trim();
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(unfenced) as {
    vocalizedArabic?: string;
    indonesian?: string;
    english?: string;
  };
}

async function enhanceSingleChunk(
  ai: GoogleGenAI,
  params: {
    tafsirName: string;
    verseKey: string;
    chunkText: string;
    sourceLanguage: 'ar' | 'en';
    needVocalizedArabic: boolean;
    needIndonesian: boolean;
    needEnglish: boolean;
  },
): Promise<{vocalizedArabic?: string; indonesian?: string; english?: string}> {
  const properties: Record<string, {type: string; description: string}> = {};
  const required: string[] = [];

  if (params.needVocalizedArabic) {
    properties.vocalizedArabic = {
      type: 'string',
      description:
        'Teks tafsir Arab yang sama persis kata demi kata dengan pemberian harakat (tashkil) lengkap dan benar sesuai ilmu Nahwu, Sharaf, dan I\'rab.',
    };
    required.push('vocalizedArabic');
  }
  if (params.needIndonesian) {
    properties.indonesian = {
      type: 'string',
      description:
        'Terjemahan Bahasa Indonesia yang benar, ilmiah, setia pada makna syar\'i, dan mudah dipahami.',
    };
    required.push('indonesian');
  }
  if (params.needEnglish) {
    properties.english = {
      type: 'string',
      description:
        'Accurate, scholarly English translation faithful to the classical tafsir text.',
    };
    required.push('english');
  }

  const systemInstruction = [
    'Anda adalah pakar bahasa Arab klasik (Nahwu, Sharaf, I\'rab, Balaghah) dan penerjemah kitab tafsir Al-Qur\'an muktabar.',
    'PRINSIP MUTLAK:',
    '1. Untuk bidang vocalizedArabic: Berikan harakat lengkap dan benar (fathah, kasrah, dhammah, sukun, syaddah, tanwin) sesuai kaidah Nahwu, Sharaf, dan I\'rab pada setiap kata Arab di naskah tafsir.',
    '2. JANGAN mengubah, menghapus, menambah, meringkas, atau memparafrasekan satu kata pun dari naskah Arab asli. Pertahankan kutipan ayat Al-Qur\'an persis seperti aslinya.',
    '3. Untuk bidang indonesian: Terjemahkan keseluruhan isi naskah tafsir ke dalam Bahasa Indonesia yang baku, akurat, fasih, dan setia pada makna kitab tafsir.',
    '4. Untuk bidang english: Translate the entire tafsir passage into clear, accurate, scholarly English faithful to the original text.',
    '5. Kembalikan HANYA objek JSON sesuai skema tanpa teks tambahan.',
  ].join('\n');

  const userPrompt = [
    `Kitab Tafsir: ${params.tafsirName}`,
    `Ayat: QS. ${params.verseKey}`,
    `Bahasa Naskah Sumber: ${params.sourceLanguage === 'ar' ? 'Arab' : 'Inggris'}`,
    '',
    'Naskah Tafsir Sumber:',
    params.chunkText,
  ].join('\n');

  const attempts: Array<{model: string; generation_config?: {thinking_level: 'minimal' | 'low'}}> = [
    {model: 'gemini-3.5-flash-lite'},
    {model: 'gemini-helium', generation_config: {thinking_level: 'minimal'}},
  ];

  let lastError: unknown;
  for (let i = 0; i < attempts.length; i++) {
    const cfg = attempts[i];
    try {
      const interaction = await ai.interactions.create({
        model: cfg.model,
        input: userPrompt,
        system_instruction: systemInstruction,
        ...(cfg.generation_config ? {generation_config: cfg.generation_config} : {}),
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties,
            required,
          },
        },
        store: false,
      });

      const rawOutput = interaction.output_text?.trim();
      if (!rawOutput) {
        throw new Error('Respons kosong dari layanan bahasa Arab.');
      }

      return parseEnhancedJson(rawOutput);
    } catch (err) {
      lastError = err;
      if (i === 0) {
        await new Promise((resolve) => setTimeout(resolve, 400));
      }
    }
  }
  throw lastError;
}

const VERSE_KEY_REGEX = /^\d{1,3}:\d{1,3}$/;

async function startServer() {
  const app = express();
  app.use(
    compression({
      threshold: 1024,
      filter: (req, res) => {
        if (/\.(gz|mp3|webp|jpg|jpeg|png)$/i.test(req.path)) return false;
        return compression.filter(req, res);
      },
    }),
  );
  const defaultJsonParser = express.json({limit: '256kb'});
  app.use((req, res, next) => {
    if (req.path === '/api/tasmi/transcribe') {
      next();
      return;
    }
    defaultJsonParser(req, res, next);
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ok: true});
  });

  // Universal mobile Arabic Qur'an recitation transcription route (works on all Android & iOS phones)
  const ALLOWED_AUDIO_MIMES = new Set([
    'audio/wav',
    'audio/x-wav',
    'audio/wave',
    'audio/webm',
    'audio/mp4',
    'audio/m4a',
    'audio/x-m4a',
    'audio/aac',
    'audio/mpeg',
    'audio/mp3',
    'audio/ogg',
  ]);

  const TASMI_TRANSCRIBE_PROMPT =
    "Transcribe this Arabic Qur'an recitation strictly and literally word-for-word in standard Arabic script (not Urdu/Farsi letters). Output ONLY the exact Arabic words actually spoken in the recording. If there is only silence, breathing, or background noise with no Arabic speech, return an empty string. Never invent, complete, or correct missing words.";

  function cleanArabicTranscript(raw: string): string {
    return raw
      .replace(/[\u06CC\u06D2\u06D3]/g, 'ي')
      .replace(/[\u06C1\u06C2\u06C3\u06BE]/g, 'ه')
      .replace(/[\u06A9\u06AA]/g, 'ك')
      .replace(/\u06BA/g, 'ن')
      .replace(/[^\u0600-\u06FF\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  app.post(
    '/api/tasmi/transcribe',
    express.json({limit: '6mb'}),
    async (req: Request, res: Response) => {
      const body = req.body as Record<string, unknown> | null;
      if (!body || typeof body !== 'object') {
        res.status(400).json({error: 'Data audio tidak valid.'});
        return;
      }

      const audioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
      const rawMime =
        typeof body.mimeType === 'string'
          ? body.mimeType.split(';')[0].trim().toLowerCase()
          : 'audio/wav';
      const normalizedMime =
        rawMime === 'audio/x-wav' || rawMime === 'audio/wave'
          ? 'audio/wav'
          : rawMime === 'audio/x-m4a' || rawMime === 'audio/m4a'
            ? 'audio/mp4'
            : rawMime === 'audio/mp3'
              ? 'audio/mpeg'
              : ALLOWED_AUDIO_MIMES.has(rawMime)
                ? rawMime
                : 'audio/wav';

      if (!audioBase64 || audioBase64.length < 100 || audioBase64.length > 5_500_000) {
        res.status(400).json({error: 'Rekaman suara terlalu pendek atau melebihi batas ukuran.'});
        return;
      }

      const audioAi = getAudioGeminiClient();
      if (!audioAi) {
        res.status(503).json({
          error:
            'Layanan transkripsi suara server belum aktif. Gunakan Mode Web Speech atau periksa pengaturan API.',
        });
        return;
      }

      // Primary: gemini-3.5-flash-lite strictly obeys standard Arabic script instructions (prevents Bengali/Urdu script drift).
      // Fallback: gemini-3.5-transcribe if flash-lite is temporarily unavailable.
      const modelCandidates = ['gemini-3.5-flash-lite', 'gemini-3.5-transcribe'] as const;
      let lastErr: unknown = null;

      for (const modelName of modelCandidates) {
        try {
          const interaction = await audioAi.interactions.create({
            model: modelName,
            input: [
              {
                type: 'audio',
                data: audioBase64,
                mime_type: normalizedMime,
              },
              {
                type: 'text',
                text: TASMI_TRANSCRIBE_PROMPT,
              },
            ],
            store: false,
          });

          const rawOut = (interaction.output_text || '').trim();
          const transcript = cleanArabicTranscript(rawOut);
          // If a model drifted into non-Arabic script despite hearing speech, try the next candidate
          if (rawOut.length > 0 && transcript.length === 0 && modelName !== modelCandidates[modelCandidates.length - 1]) {
            continue;
          }
          res.json({
            transcript,
            confidence: transcript ? 0.92 : 0,
            engine: modelName,
          });
          return;
        } catch (err) {
          lastErr = err;
          const msg = err instanceof Error ? err.message : String(err);
          console.error(`[tasmi/transcribe] ${modelName} (${normalizedMime}) failed:`, msg);
          // Only stop immediately on invalid API key; otherwise fall through to fallback model
          if (/API_KEY_INVALID|PERMISSION_DENIED/i.test(msg)) {
            break;
          }
        }
      }

      const message = lastErr instanceof Error ? lastErr.message : 'Gagal mengenali bacaan audio.';
      const status = /429|RESOURCE_EXHAUSTED/i.test(message)
        ? 429
        : /403|PERMISSION_DENIED|API_KEY_INVALID/i.test(message)
          ? 403
          : 502;
      res.status(status).json({
        error:
          status === 429
            ? 'Server pengenal suara sedang padat. Tunggu beberapa detik atau gunakan Mode Web Speech.'
            : 'Gagal memproses rekaman suara saat ini. Pastikan koneksi internet stabil lalu coba lagi.',
      });
    },
  );

  // Lightweight cached Nominatim geocoding proxy for worldwide village/desa lookup
  const geoCache = new Map<string, {ts: number; data: unknown}>();
  const GEO_CACHE_TTL = 1000 * 60 * 60 * 12; // 12 hours

  app.get('/api/geo/search', async (req: Request, res: Response) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (q.length < 2 || q.length > 120) {
      res.status(400).json({error: 'Kata kunci wilayah minimal 2 karakter.'});
      return;
    }
    const cacheKey = `s:${q.toLowerCase()}`;
    const hit = geoCache.get(cacheKey);
    if (hit && Date.now() - hit.ts < GEO_CACHE_TTL) {
      res.json(hit.data);
      return;
    }
    try {
      const fetchNominatim = async (searchText: string) => {
        const url = new URL('https://nominatim.openstreetmap.org/search');
        url.searchParams.set('q', searchText);
        url.searchParams.set('format', 'jsonv2');
        url.searchParams.set('addressdetails', '1');
        url.searchParams.set('limit', '10');
        url.searchParams.set('accept-language', 'id,en');

        const upstream = await fetch(url.toString(), {
          headers: {
            'User-Agent': 'QuranHafalanParaSahabat/2.1 (prayer-times-qibla)',
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(8000),
        });
        if (!upstream.ok) return null;
        return (await upstream.json()) as Array<{
          display_name?: string;
          lat?: string;
          lon?: string;
          address?: Record<string, string>;
        }>;
      };

      let raw = await fetchNominatim(q);
      if (raw === null) {
        res.status(502).json({error: 'Layanan pencarian wilayah sementara sibuk.'});
        return;
      }

      // If user typed Indonesian prefixes like "Desa Sumberagung Bantul" or "Kec. Jetis",
      // strip administrative prefixes and retry so Nominatim matches the exact village cleanly.
      if (raw.length === 0) {
        const cleaned = q
          .replace(/\b(desa|ds\.?|kelurahan|kel\.?|kecamatan|kec\.?|kabupaten|kab\.?|dusun|dsn\.?|kampung|kp\.?)\b/gi, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (cleaned.length >= 2 && cleaned.toLowerCase() !== q.toLowerCase()) {
          const retry = await fetchNominatim(cleaned);
          if (retry && retry.length > 0) {
            raw = retry;
          }
        }
      }
      const items = raw
        .map((r) => {
          const lat = Number(r.lat);
          const lng = Number(r.lon);
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
          const a = r.address || {};
          const village = a.village || a.hamlet || a.suburb || a.neighbourhood || a.quarter || '';
          const district = a.city_district || a.subdistrict || a.district || a.municipality || '';
          const city = a.city || a.town || a.regency || a.county || '';
          const state = a.state || a.province || a.region || '';
          const country = a.country || '';
          const parts = [village, district, city].filter(Boolean);
          const label = parts.length > 0 ? parts.slice(0, 2).join(', ') : (r.display_name || '').split(',').slice(0, 2).join(',').trim();
          const subParts = [parts.length > 2 ? parts[2] : '', state, country].filter(Boolean);
          return {
            label: label || 'Lokasi Terpilih',
            subLabel: subParts.join(', '),
            village: village || undefined,
            district: district || undefined,
            city: city || undefined,
            state: state || undefined,
            country: country || undefined,
            countryCode: a.country_code?.toLowerCase(),
            lat,
            lng,
          };
        })
        .filter(Boolean);

      if (geoCache.size > 400) {
        const firstKey = geoCache.keys().next().value;
        if (firstKey) geoCache.delete(firstKey);
      }
      geoCache.set(cacheKey, {ts: Date.now(), data: {results: items}});
      res.json({results: items});
    } catch {
      res.status(502).json({error: 'Gagal menghubungi pencarian wilayah. Gunakan daftar kota offline atau GPS.'});
    }
  });

  app.get('/api/geo/reverse', async (req: Request, res: Response) => {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      res.status(400).json({error: 'Koordinat lintang/bujur tidak valid.'});
      return;
    }
    const cacheKey = `r:${lat.toFixed(3)},${lon.toFixed(3)}`;
    const hit = geoCache.get(cacheKey);
    if (hit && Date.now() - hit.ts < GEO_CACHE_TTL) {
      res.json(hit.data);
      return;
    }
    try {
      const url = new URL('https://nominatim.openstreetmap.org/reverse');
      url.searchParams.set('lat', String(lat));
      url.searchParams.set('lon', String(lon));
      url.searchParams.set('zoom', '18');
      url.searchParams.set('format', 'jsonv2');
      url.searchParams.set('addressdetails', '1');
      url.searchParams.set('accept-language', 'id,en');

      const upstream = await fetch(url.toString(), {
        headers: {
          'User-Agent': 'QuranHafalanParaSahabat/2.1 (prayer-times-qibla)',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(8000),
      });
      if (!upstream.ok) {
        res.status(502).json({error: 'Gagal membaca nama desa/wilayah.'});
        return;
      }
      const r = (await upstream.json()) as {
        display_name?: string;
        address?: Record<string, string>;
      };
      const a = r.address || {};
      const village = a.village || a.hamlet || a.suburb || a.neighbourhood || a.quarter || '';
      const district = a.city_district || a.subdistrict || a.district || a.municipality || '';
      const city = a.city || a.town || a.regency || a.county || '';
      const state = a.state || a.province || a.region || '';
      const country = a.country || '';
      const primary = [village, district].filter(Boolean).join(', ') || city || state || 'Lokasi GPS';
      const secondary = [village || district ? city : '', state, country].filter(Boolean).join(', ');

      const payload = {
        label: primary,
        subLabel: secondary,
        village: village || undefined,
        district: district || undefined,
        city: city || undefined,
        state: state || undefined,
        country: country || undefined,
        countryCode: a.country_code?.toLowerCase(),
        lat,
        lng: lon,
      };
      if (geoCache.size > 400) {
        const firstKey = geoCache.keys().next().value;
        if (firstKey) geoCache.delete(firstKey);
      }
      geoCache.set(cacheKey, {ts: Date.now(), data: payload});
      res.json(payload);
    } catch {
      res.status(502).json({error: 'Nama desa belum dapat dimuat (offline), koordinat GPS tetap aktif.'});
    }
  });

  app.post('/api/tafsir/enhance', async (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      res.status(400).json({error: 'Permintaan tidak valid.'});
      return;
    }

    const tafsirId = typeof body.tafsirId === 'number' && Number.isInteger(body.tafsirId) ? body.tafsirId : null;
    const verseKey = typeof body.verseKey === 'string' ? body.verseKey.trim() : '';
    const tafsirName = typeof body.tafsirName === 'string' ? body.tafsirName.trim() : '';
    const sourceText = typeof body.sourceText === 'string' ? body.sourceText.trim() : '';
    const sourceLanguage = body.sourceLanguage === 'en' ? 'en' : body.sourceLanguage === 'ar' ? 'ar' : null;
    const needVocalizedArabic = Boolean(body.needVocalizedArabic) && sourceLanguage === 'ar';
    const needIndonesian = Boolean(body.needIndonesian);
    const needEnglish = Boolean(body.needEnglish);

    if (
      tafsirId === null ||
      !VERSE_KEY_REGEX.test(verseKey) ||
      !tafsirName ||
      tafsirName.length > 120 ||
      !sourceText ||
      sourceText.length > 120000 ||
      !sourceLanguage
    ) {
      res.status(400).json({error: 'Parameter naskah tafsir tidak valid.'});
      return;
    }

    if (!needVocalizedArabic && !needIndonesian && !needEnglish) {
      res.json({});
      return;
    }

    const cacheKey = `${tafsirId}:${verseKey}:${needVocalizedArabic ? 1 : 0}:${needIndonesian ? 1 : 0}:${needEnglish ? 1 : 0}`;
    const cached = cacheGet(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Layanan harakat & terjemahan kitab tafsir belum aktif. Pastikan GEMINI_API_KEY telah diatur di Settings > Secrets.',
      });
      return;
    }

    try {
      const {chunks, truncated} = splitTextIntoChunks(sourceText, 2400, 4);
      const chunkResults = await Promise.all(
        chunks.map((chunkText) =>
          enhanceSingleChunk(ai, {
            tafsirName,
            verseKey,
            chunkText,
            sourceLanguage,
            needVocalizedArabic,
            needIndonesian,
            needEnglish,
          }),
        ),
      );

      const result: EnhancedTafsirPayload = {
        partialNotice: truncated,
      };
      if (needVocalizedArabic) {
        result.vocalizedArabic = chunkResults
          .map((c) => c.vocalizedArabic?.trim() || '')
          .filter(Boolean)
          .join('\n\n');
      }
      if (needIndonesian) {
        result.indonesian = chunkResults
          .map((c) => c.indonesian?.trim() || '')
          .filter(Boolean)
          .join('\n\n');
      }
      if (needEnglish) {
        result.english = chunkResults
          .map((c) => c.english?.trim() || '')
          .filter(Boolean)
          .join('\n\n');
      }

      cacheSet(cacheKey, result);
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal memproses harakat dan terjemahan tafsir.';
      const status =
        /429|RESOURCE_EXHAUSTED/i.test(message)
          ? 429
          : /403|PERMISSION_DENIED|API_KEY_INVALID/i.test(message)
            ? 403
            : 502;
      res.status(status).json({
        error:
          status === 429
            ? 'Batas pemrosesan sementara tercapai. Silakan coba lagi beberapa saat lagi.'
            : status === 403
              ? 'Akses kunci API ditolak. Periksa pengaturan kunci API di Settings > Secrets.'
              : 'Gagal menyusun harakat dan terjemahan tafsir saat ini. Silakan coba ulang.',
      });
    }
  });

  const offlineStaticOptions = {
    maxAge: '7d',
    setHeaders: (res: Response, filePath: string) => {
      if (filePath.endsWith('.gz')) {
        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('Cache-Control', 'public, max-age=2592000, immutable');
      }
    },
  };

  const setNoCacheHeaders = (res: Response) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
  };

  if (!isProd) {
    app.get('/version.json', (_req: Request, res: Response) => {
      setNoCacheHeaders(res);
      res.json({buildId: 'dev', builtAt: new Date().toISOString()});
    });
    const publicOfflineDir = path.resolve(__dirname, 'public', 'offline');
    if (fs.existsSync(publicOfflineDir)) {
      app.use('/offline', express.static(publicOfflineDir, offlineStaticOptions));
    }
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const distOfflineDir = path.join(distDir, 'offline');
    if (fs.existsSync(distOfflineDir)) {
      app.use('/offline', express.static(distOfflineDir, offlineStaticOptions));
    }
    app.use(
      express.static(distDir, {
        maxAge: '1d',
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (
            base === 'index.html' ||
            base === 'sw.js' ||
            base === 'registerSW.js' ||
            base === 'manifest.webmanifest' ||
            base === 'version.json' ||
            /^workbox-.*\.js$/.test(base)
          ) {
            setNoCacheHeaders(res);
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      }),
    );
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        setNoCacheHeaders(res);
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build belum tersedia. Jalankan npm run build terlebih dahulu.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`QUR'AN HAFALAN PARA SAHABAT server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
