/**
 * Arabic text normalization, slug generation, and locale formatting utilities.
 * Stores original text untouched; normalizes strictly for search & comparison.
 */

const ARABIC_DIACRITICS = /[\u064B-\u065F\u0670\u06D6-\u06ED]/g;
const TATWEEL = /\u0640/g;

const EASTERN_ARABIC_DIGITS: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
};

export function normalizeArabicText(input: string | null | undefined): string {
  if (!input) return '';
  return input
    .replace(ARABIC_DIACRITICS, '')
    .replace(TATWEEL, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[٠-٩]/g, (d) => EASTERN_ARABIC_DIGITS[d] || d)
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function matchesArabicSearch(
  query: string,
  fields: Array<string | number | null | undefined>
): boolean {
  const normalizedQuery = normalizeArabicText(query);
  if (!normalizedQuery) return true;
  const tokens = normalizedQuery.split(' ').filter(Boolean);
  const combinedHaystack = fields
    .map((f) => normalizeArabicText(f != null ? String(f) : ''))
    .join(' ');
  return tokens.every((token) => combinedHaystack.includes(token));
}

export function generateArabicSlug(title: string, fallbackPrefix = 'item'): string {
  const cleaned = title
    .trim()
    .replace(ARABIC_DIACRITICS, '')
    .replace(TATWEEL, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();

  return cleaned || `${fallbackPrefix}-${Date.now()}`;
}

export function formatArabicDate(dateInput: string | Date | null | undefined): string {
  if (!dateInput) return 'غير محدد';
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return String(dateInput);
  return new Intl.DateTimeFormat('ar-EG', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date);
}

export function formatFileSizeArabic(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '٠ بايت';
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${kb.toFixed(1)} كيلوبايت`;
  }
  const mb = kb / 1024;
  return `${mb.toFixed(2)} ميجابايت`;
}
