import { assetUrl } from '../lib/backend.ts';
import React, { useState } from 'react';
import { BookOpen, Download } from 'lucide-react';
import { BookItem } from '../types/cms.ts';
import { AppLink } from './AppLink.tsx';

interface BookCardProps {
  book: BookItem;
  onSelectBook: (slug: string) => void;
  onReadBook?: (book: BookItem) => void;
  onDownloadBook?: (book: BookItem) => void;
}

export const BookCard: React.FC<BookCardProps> = ({
  book,
  onSelectBook,
  onReadBook,
  onDownloadBook,
}) => {
  const [imgError, setImgError] = useState(false);

  const primaryCategory = book.categories?.[0]?.name || null;
  const metadataParts: string[] = [];
  if (primaryCategory) metadataParts.push(primaryCategory);
  if (book.publicationYear) metadataParts.push(`إصدار ${book.publicationYear}`);
  if (book.pageCount) metadataParts.push(`${book.pageCount} صفحة`);

  const bookRoute = { page: 'book_detail' as const, slug: book.slug };
  const handleBookNavigate = () => onSelectBook(book.slug);

  return (
    <article className="group flex flex-col bg-[#FAF7F0] dark:bg-[#1E211E] border border-[#DDD5C4] dark:border-[#323732] rounded-sm overflow-hidden transition-transform duration-150 hover:-translate-y-0.5">
      {/* 3:4 Book Cover Frame with Resilient Editorial Fallback */}
      <AppLink
        route={bookRoute}
        onNavigate={handleBookNavigate}
        aria-label={`عرض تفاصيل كتاب ${book.title}`}
        className="block relative aspect-[3/4] w-full bg-[#193D33] overflow-hidden cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B2945D]"
      >
        {book.coverUrl && !imgError ? (
          <img
            src={assetUrl(book.coverUrl)}
            alt={`غلاف كتاب ${book.title} — الكاتب جهاد حجاج`}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
          />
        ) : (
          <div className="w-full h-full p-5 flex flex-col justify-between bg-[#193D33] text-[#F5F0E6] select-none">
            <div className="border border-[#B2945D]/40 h-full p-4 flex flex-col justify-between">
              <div className="text-[11px] text-[#D4BE94] tracking-normal whitespace-nowrap">
                الكاتب جهاد{'\u00A0'}حجاج
              </div>
              <div className="my-auto py-2">
                <h4 className="font-editorial text-xl font-bold leading-snug text-[#F5F0E6] line-clamp-3">
                  {book.title}
                </h4>
                {book.subtitle && (
                  <p className="text-xs text-[#D4BE94]/90 mt-1.5 line-clamp-2">
                    {book.subtitle}
                  </p>
                )}
              </div>
              <div className="pt-2 border-t border-[#B2945D]/30 text-[11px] text-[#D4BE94]/80 flex items-center justify-between">
                <span>المكتبة الرقمية</span>
                {book.publicationYear && <span className="tabular-nums">{book.publicationYear}</span>}
              </div>
            </div>
          </div>
        )}
      </AppLink>

      {/* Content Zone */}
      <div className="p-5 flex-1 flex flex-col justify-between">
        <div>
          {/* Unboxed Metadata Discipline (No pills) */}
          {metadataParts.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#5C5D57] dark:text-[#A6A8A0] mb-2 tabular-nums">
              {metadataParts.map((part, idx) => (
                <React.Fragment key={idx}>
                  {idx > 0 && <span aria-hidden="true">·</span>}
                  <span>{part}</span>
                </React.Fragment>
              ))}
            </div>
          )}

          <h3 className="font-editorial text-xl font-bold text-[#262724] dark:text-[#F2EFE9] leading-snug">
            <AppLink
              route={bookRoute}
              onNavigate={handleBookNavigate}
              className="text-right hover:text-[#193D33] dark:hover:text-[#C8AA72] transition-colors focus:outline-none focus-visible:underline"
            >
              {book.title}
            </AppLink>
          </h3>

          {book.subtitle && (
            <p className="text-xs text-[#5C5D57] dark:text-[#A6A8A0] mt-1 line-clamp-1">
              {book.subtitle}
            </p>
          )}

          {book.shortDescription && (
            <p className="text-sm text-[#5C5D57] dark:text-[#A6A8A0] mt-2.5 line-clamp-2 leading-relaxed">
              {book.shortDescription}
            </p>
          )}
        </div>

        {/* Action Row */}
        <div className="pt-4 mt-4 border-t border-[#DDD5C4]/70 dark:border-[#323732] flex items-center justify-between gap-2">
          <AppLink
            route={bookRoute}
            onNavigate={handleBookNavigate}
            className="text-xs font-medium text-[#193D33] dark:text-[#C8AA72] hover:underline whitespace-nowrap shrink-0 py-1"
          >
            تفاصيل الكتاب
          </AppLink>

          <div className="flex items-center gap-2 shrink-0">
            {book.allowReading && book.pdfFileId && onReadBook && (
              <button
                type="button"
                onClick={() => onReadBook(book)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#193D33] text-[#F5F0E6] hover:bg-[#122D25] rounded-sm transition-colors whitespace-nowrap shrink-0"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>قراءة</span>
              </button>
            )}
            {book.allowDownload && book.pdfFileId && onDownloadBook && (
              <button
                type="button"
                onClick={() => onDownloadBook(book)}
                title="تحميل النسخة الرقمية PDF"
                aria-label={`تحميل كتاب ${book.title}`}
                className="inline-flex items-center justify-center p-1.5 text-xs border border-[#DDD5C4] dark:border-[#323732] text-[#262724] dark:text-[#F2EFE9] hover:border-[#B2945D] rounded-sm transition-colors shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
};
