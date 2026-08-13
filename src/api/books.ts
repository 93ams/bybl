export interface BookPreview {
  isbn: string;
  title: string;
  authors: string[];
  coverUrl?: string;
  language?: string;
}

function normalizeLanguage(lang?: string): string | undefined {
  if (!lang) return undefined;
  let l = lang.toLowerCase().trim();
  if (l.startsWith('/languages/')) {
    l = l.replace('/languages/', '');
  }
  const iso6392Map: Record<string, string> = {
    eng: 'en', fre: 'fr', fra: 'fr', spa: 'es', ger: 'de', deu: 'de',
    ita: 'it', por: 'pt', nld: 'nl', dut: 'nl', rus: 'ru', jpn: 'ja',
    chi: 'zh', zho: 'zh', kor: 'ko', hin: 'hi', swe: 'sv', dan: 'da',
    nor: 'no', pol: 'pl', ara: 'ar', tur: 'tr', fin: 'fi', gre: 'el', ell: 'el'
  };
  if (iso6392Map[l]) return iso6392Map[l];
  if (l.length === 3) return undefined;
  return l;
}

interface CacheEntry {
  data: BookPreview | null;
  timestamp: number;
}
const CACHE_DURATION_MS = 1000 * 60 * 60 * 24; // 24 hours
const bookCache = new Map<string, CacheEntry>();

export async function fetchBookByISBN(isbn: string, signal?: AbortSignal, bypassCache: boolean = false): Promise<BookPreview | null> {
  if (!bypassCache) {
    const cached = bookCache.get(isbn);
    if (cached && (Date.now() - cached.timestamp < CACHE_DURATION_MS)) {
      return cached.data;
    }
  }

  let networkError = false;

  try {
    const response = await fetch(`https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn}`, { signal });
    if (response.ok) {
      const data = await response.json();
      if (data.items && data.items.length > 0) {
        const volumeInfo = data.items[0].volumeInfo;
        const result = {
          isbn,
          title: volumeInfo.title || 'Unknown Title',
          authors: volumeInfo.authors || [],
          coverUrl: volumeInfo.imageLinks?.thumbnail?.replace('http:', 'https:'),
          language: normalizeLanguage(volumeInfo.language),
        };
        bookCache.set(isbn, { data: result, timestamp: Date.now() });
        return result;
      }
    } else {
      networkError = true;
    }
  } catch (error: any) {
    if (error.name === 'AbortError') {
      throw error;
    }
    networkError = true;
    console.warn('Google API failed', error);
  }

  // Fallback to OpenLibrary
  try {
    const openLibRes = await fetch(`https://openlibrary.org/search.json?isbn=${isbn}`, { signal });
    if (openLibRes.ok) {
      const data = await openLibRes.json();
      if (data.docs && data.docs.length > 0) {
        const doc = data.docs[0];
        const result = {
          isbn,
          title: doc.title || 'Unknown Title',
          authors: doc.author_name || [],
          coverUrl: doc.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg` : undefined,
          language: Array.isArray(doc.language) && doc.language.length > 0 ? normalizeLanguage(doc.language[0]) : undefined,
        };
        bookCache.set(isbn, { data: result, timestamp: Date.now() });
        return result;
      }
    } else {
      networkError = true;
    }
  } catch (err: any) {
    if (err.name === 'AbortError') {
      throw err;
    }
    networkError = true;
    console.error('OpenLibrary API failed', err);
  }

  if (!networkError) {
    bookCache.set(isbn, { data: null, timestamp: Date.now() });
  }
  return null;
}

export async function fetchBookByQuery(query: string, signal?: AbortSignal): Promise<BookPreview | null> {
  try {
    const response = await fetch(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query)}&maxResults=1`, { signal });
    if (response.ok) {
      const data = await response.json();
      if (data.items && data.items.length > 0) {
        const volumeInfo = data.items[0].volumeInfo;
        const result = {
          isbn: volumeInfo.industryIdentifiers?.find((id: any) => id.type === 'ISBN_13' || id.type === 'ISBN_10')?.identifier || '',
          title: volumeInfo.title || 'Unknown Title',
          authors: volumeInfo.authors || [],
          coverUrl: volumeInfo.imageLinks?.thumbnail?.replace('http:', 'https:'),
          language: normalizeLanguage(volumeInfo.language),
        };
        return result;
      }
    }
  } catch (error: any) {
    if (error.name !== 'AbortError') {
      console.warn('Google API search failed', error);
    }
  }
  return null;
}
