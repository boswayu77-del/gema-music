import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';
import type { LyricsTranslationLang, LyricsTranslationPayload } from '@/lib/types';
import { isValidVideoId } from '@/lib/ytmusic-validators';

export const runtime = 'nodejs';

interface IncomingLine {
  id: string;
  text: string;
}

interface TranslateRequestBody {
  videoId?: string;
  title?: string;
  artist?: string;
  targetLang?: LyricsTranslationLang;
  lines?: IncomingLine[];
}

const MAX_CACHE_ENTRIES = 100;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const translationCache = new Map<
  string,
  { value: LyricsTranslationPayload; expiresAt: number }
>();

function readCache(key: string): LyricsTranslationPayload | null {
  const entry = translationCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    translationCache.delete(key);
    return null;
  }
  return entry.value;
}

function writeCache(key: string, value: LyricsTranslationPayload) {
  if (translationCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = translationCache.keys().next().value;
    if (oldest !== undefined) translationCache.delete(oldest);
  }
  translationCache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
}

export async function POST(req: NextRequest) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { error: 'Layanan terjemahan lirik belum dikonfigurasi di server.' },
      { status: 503 }
    );
  }

  let body: TranslateRequestBody;
  try {
    body = (await req.json()) as TranslateRequestBody;
  } catch {
    return NextResponse.json(
      { error: 'Permintaan tidak valid.' },
      { status: 400 }
    );
  }

  const videoId = typeof body.videoId === 'string' ? body.videoId.trim() : '';
  const targetLang: LyricsTranslationLang =
    body.targetLang === 'en' ? 'en' : 'id';

  if (!videoId || !isValidVideoId(videoId)) {
    return NextResponse.json(
      { error: 'ID lagu tidak valid.' },
      { status: 400 }
    );
  }

  const rawLines = Array.isArray(body.lines) ? body.lines : [];
  const cleanLines = rawLines
    .filter(
      (line): line is IncomingLine =>
        Boolean(line) &&
        typeof line.id === 'string' &&
        typeof line.text === 'string' &&
        line.text.trim().length > 0
    )
    .slice(0, 160)
    .map((line) => ({
      id: line.id.slice(0, 40),
      text: line.text.trim().slice(0, 220),
    }));

  if (cleanLines.length === 0) {
    return NextResponse.json(
      { error: 'Tidak ada baris lirik yang dapat diterjemahkan.' },
      { status: 400 }
    );
  }

  const cacheKey = `${videoId}:${targetLang}`;
  const cached = readCache(cacheKey);
  if (cached) {
    return NextResponse.json(cached);
  }

  const targetLanguageLabel =
    targetLang === 'id' ? 'natural, poetic Indonesian (Bahasa Indonesia)' : 'natural, poetic English';

  const titleHint =
    typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
  const artistHint =
    typeof body.artist === 'string' ? body.artist.trim().slice(0, 100) : '';

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const prompt = [
    `Translate each lyric line of the song "${titleHint || 'Unknown'}" by "${artistHint || 'Unknown'}" into ${targetLanguageLabel}.`,
    'Rules:',
    '- Preserve the exact "id" for every line.',
    '- Keep translations concise, rhythmic, and faithful to the emotional meaning of a song lyric.',
    '- If a line is already in the target language, return a clean natural rendering or the same line.',
    '- Do not omit any line.',
    '',
    'Input lines JSON:',
    JSON.stringify(cleanLines),
  ].join('\n');

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            translations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  text: { type: Type.STRING },
                },
                required: ['id', 'text'],
              },
            },
          },
          required: ['translations'],
        },
      },
    });

    const rawText = response.text?.trim();
    if (!rawText) {
      return NextResponse.json(
        { error: 'Terjemahan tidak menerima respons dari server.' },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(rawText) as {
      translations?: Array<{ id?: string; text?: string }>;
    };

    const map: Record<string, string> = {};
    for (const item of parsed.translations || []) {
      if (
        item &&
        typeof item.id === 'string' &&
        typeof item.text === 'string' &&
        item.text.trim()
      ) {
        map[item.id] = item.text.trim();
      }
    }

    if (Object.keys(map).length === 0) {
      return NextResponse.json(
        { error: 'Gagal memproses hasil terjemahan lirik.' },
        { status: 502 }
      );
    }

    const payload: LyricsTranslationPayload = {
      targetLang,
      translations: map,
    };

    writeCache(cacheKey, payload);
    return NextResponse.json(payload);
  } catch (err) {
    console.error('[translate-lyrics] failed:', err);
    return NextResponse.json(
      { error: 'Terjemahan lirik gagal dimuat. Coba beberapa saat lagi.' },
      { status: 502 }
    );
  }
}
