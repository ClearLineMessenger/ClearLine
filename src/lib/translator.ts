import { getLocaleOption } from './locales';
import { getAuthenticatedHeaders } from './authHeaders';

export interface TranslationResult {
  translatedText: string;
  detectedSourceLang: string;
  targetLocale: string;
}

const CLIENT_CACHE_LIMIT = 600;
const TRANSLATE_TIMEOUT_MS = 25_000;
const translationCache = new Map<string, TranslationResult>();
const inFlightMap = new Map<string, Promise<TranslationResult>>();

async function fetchTranslateWithTimeout(bodyPayload: Record<string, unknown>, headers: HeadersInit): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), TRANSLATE_TIMEOUT_MS);
  try {
    return await fetch('/api/translate', {
      method: 'POST',
      headers,
      body: JSON.stringify(bodyPayload),
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Translation request timed out. Please try again.');
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

export function clearTranslationCache(): void {
  translationCache.clear();
  inFlightMap.clear();
}

function cacheKey(text: string, targetLocale: string, sourceLocale?: string): string {
  return `${targetLocale}::${sourceLocale || 'auto'}::${text}`;
}

function setCachedTranslation(key: string, val: TranslationResult) {
  if (translationCache.size >= CLIENT_CACHE_LIMIT) {
    const oldestKey = translationCache.keys().next().value;
    if (oldestKey) translationCache.delete(oldestKey);
  }
  translationCache.set(key, val);
}

export function getCachedTranslation(
  text: string,
  targetLocale: string,
  sourceLocale?: string
): TranslationResult | null {
  return translationCache.get(cacheKey(text, targetLocale, sourceLocale)) || null;
}

export async function translateSingleText(input: {
  text: string;
  targetLocale: string;
  targetLanguage?: string;
  sourceLocale?: string;
}): Promise<TranslationResult> {
  const cleanText = input.text.trim();
  if (!cleanText) {
    return {
      translatedText: input.text,
      detectedSourceLang: 'Auto',
      targetLocale: input.targetLocale,
    };
  }

  const key = cacheKey(cleanText, input.targetLocale, input.sourceLocale);
  const cached = translationCache.get(key);
  if (cached) return cached;

  const existingPromise = inFlightMap.get(key);
  if (existingPromise) return existingPromise;

  const targetOpt = getLocaleOption(input.targetLocale);
  const targetLanguage =
    input.targetLanguage || targetOpt?.englishName || targetOpt?.nativeName || input.targetLocale;

  const promise = (async (): Promise<TranslationResult> => {
    const headers = await getAuthenticatedHeaders({ 'Content-Type': 'application/json' });
    const res = await fetchTranslateWithTimeout(
      {
        texts: [cleanText],
        targetLanguage,
        targetLocale: input.targetLocale,
        sourceLanguage: input.sourceLocale,
      },
      headers
    );

    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      translations?: { translatedText: string; detectedSourceLang: string }[];
      translatedText?: string;
      detectedSourceLang?: string;
    };

    if (!res.ok) {
      throw new Error(data.error || `Translation service returned ${res.status}`);
    }

    const first = data.translations?.[0];
    const result: TranslationResult = {
      translatedText: first?.translatedText || data.translatedText || cleanText,
      detectedSourceLang: first?.detectedSourceLang || data.detectedSourceLang || 'Auto',
      targetLocale: input.targetLocale,
    };
    setCachedTranslation(key, result);
    return result;
  })();

  inFlightMap.set(key, promise);
  try {
    return await promise;
  } finally {
    inFlightMap.delete(key);
  }
}

export async function translateBatchTexts(input: {
  texts: string[];
  targetLocale: string;
  targetLanguage?: string;
}): Promise<TranslationResult[]> {
  if (input.texts.length === 0) return [];

  const targetOpt = getLocaleOption(input.targetLocale);
  const targetLanguage =
    input.targetLanguage || targetOpt?.englishName || targetOpt?.nativeName || input.targetLocale;

  const missingIndices: number[] = [];
  const missingTexts: string[] = [];
  const results: (TranslationResult | null)[] = input.texts.map((text, idx) => {
    const clean = text.trim();
    if (!clean) {
      return {
        translatedText: text,
        detectedSourceLang: 'Auto',
        targetLocale: input.targetLocale,
      };
    }
    const cached = translationCache.get(cacheKey(clean, input.targetLocale));
    if (cached) return cached;
    missingIndices.push(idx);
    missingTexts.push(clean);
    return null;
  });

  if (missingTexts.length > 0) {
    // Process in chunks of up to 15 messages per call
    for (let start = 0; start < missingTexts.length; start += 15) {
      const sliceTexts = missingTexts.slice(start, start + 15);
      const sliceIndices = missingIndices.slice(start, start + 15);
      const headers = await getAuthenticatedHeaders({ 'Content-Type': 'application/json' });

      const res = await fetchTranslateWithTimeout(
        {
          texts: sliceTexts,
          targetLanguage,
          targetLocale: input.targetLocale,
        },
        headers
      );

      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        translations?: { translatedText: string; detectedSourceLang: string }[];
      };

      if (!res.ok) {
        throw new Error(data.error || `Batch translation error (${res.status})`);
      }

      const translatedList = data.translations || [];
      sliceTexts.forEach((origText, i) => {
        const entry = translatedList[i];
        const out: TranslationResult = {
          translatedText: entry?.translatedText || origText,
          detectedSourceLang: entry?.detectedSourceLang || 'Auto',
          targetLocale: input.targetLocale,
        };
        setCachedTranslation(cacheKey(origText, input.targetLocale), out);
        results[sliceIndices[i]] = out;
      });
    }
  }

  return results.map(
    (item, idx) =>
      item || {
        translatedText: input.texts[idx],
        detectedSourceLang: 'Auto',
        targetLocale: input.targetLocale,
      }
  );
}
