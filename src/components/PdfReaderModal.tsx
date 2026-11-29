import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Maximize2,
  Minimize2,
  Search,
  X,
  ZoomIn,
  ZoomOut,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { BookItem } from '../types/cms.ts';
import { matchesArabicSearch } from '../lib/arabic-utils.ts';

interface PdfReaderModalProps {
  book: BookItem;
  authToken?: string | null;
  onClose: () => void;
  onDownload?: (book: BookItem) => void;
}

export const PdfReaderModal: React.FC<PdfReaderModalProps> = ({
  book,
  authToken,
  onClose,
  onDownload,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const [pageNumber, setPageNumber] = useState<number>(1);
  const [pageInput, setPageInput] = useState<string>('1');
  const [numPages, setNumPages] = useState<number>(0);
  const [scale, setScale] = useState<number>(1.2);
  const [loading, setLoading] = useState<boolean>(true);
  const [renderingPage, setRenderingPage] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [useFallbackIframe, setUseFallbackIframe] = useState<boolean>(false);

  // Search state inside PDF
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchingText, setSearchingText] = useState<boolean>(false);
  const [searchMatches, setSearchMatches] = useState<number[]>([]);
  const [searchPerformed, setSearchPerformed] = useState<boolean>(false);

  const pdfStreamUrl = `/api/books/${book.id}/read-pdf${
    authToken ? `?token=${encodeURIComponent(authToken)}` : ''
  }`;

  useEffect(() => {
    let isCancelled = false;
    setLoading(true);
    setError(null);

    const loadDocument = async () => {
      try {
        const headers: Record<string, string> = {};
        if (authToken) {
          headers.Authorization = `Bearer ${authToken}`;
        }

        const response = await fetch(`/api/books/${book.id}/read-pdf`, { headers });
        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          throw new Error(errData.error || 'تعذر تحميل ملف الكتاب للقراءة.');
        }

        const arrayBuffer = await response.arrayBuffer();
        if (isCancelled) return;

        try {
          const pdfjsLib = await import('pdfjs-dist');
          if (isCancelled) return;
          pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;
          const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
          const loadedPdf = await loadingTask.promise;
          if (isCancelled) return;
          setPdfDoc(loadedPdf);
          setNumPages(loadedPdf.numPages);
          setPageNumber(1);
          setPageInput('1');
          setLoading(false);
        } catch (workerErr) {
          console.warn('Falling back to native PDF frame viewer:', workerErr);
          if (!isCancelled) {
            setUseFallbackIframe(true);
            setLoading(false);
          }
        }
      } catch (err: any) {
        if (!isCancelled) {
          setError(err.message || 'حدث خطأ أثناء تحميل ملف الـ PDF.');
          setLoading(false);
        }
      }
    };

    loadDocument();

    return () => {
      isCancelled = true;
    };
  }, [book.id, authToken]);

  useEffect(() => {
    if (!pdfDoc || !canvasRef.current || useFallbackIframe) return;
    let isCancelled = false;
    setRenderingPage(true);

    const renderCurrentPage = async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (isCancelled || !canvasRef.current) return;

        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        const context = canvas.getContext('2d');
        if (!context) return;

        const outputScale = window.devicePixelRatio || 1;
        canvas.width = Math.floor(viewport.width * outputScale);
        canvas.height = Math.floor(viewport.height * outputScale);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const transform =
          outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : undefined;

        await page.render({
          canvasContext: context,
          transform,
          viewport,
        }).promise;
      } catch (err) {
        console.error('Error rendering PDF page:', err);
      } finally {
        if (!isCancelled) {
          setRenderingPage(false);
        }
      }
    };

    renderCurrentPage();

    return () => {
      isCancelled = true;
    };
  }, [pdfDoc, pageNumber, scale, useFallbackIframe]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.fullscreenElement) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const goToPage = (target: number) => {
    if (!numPages) return;
    const clamped = Math.max(1, Math.min(numPages, target));
    setPageNumber(clamped);
    setPageInput(String(clamped));
  };

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    try {
      if (!document.fullscreenElement) {
        await containerRef.current.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Ignore if fullscreen is blocked by environment
    }
  };

  const handleTextSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pdfDoc || !searchQuery.trim()) return;
    setSearchingText(true);
    setSearchPerformed(true);
    const matches: number[] = [];

    try {
      for (let i = 1; i <= pdfDoc.numPages; i++) {
        const page = await pdfDoc.getPage(i);
        const textContent = await page.getTextContent();
        const pageString = textContent.items.map((item: any) => item.str || '').join(' ');
        if (matchesArabicSearch(searchQuery, [pageString])) {
          matches.push(i);
        }
      }
      setSearchMatches(matches);
      if (matches.length > 0) {
        goToPage(matches[0]);
      }
    } catch (err) {
      console.error('Failed searching inside PDF:', err);
    } finally {
      setSearchingText(false);
    }
  };

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label={`قارئ كتاب ${book.title}`}
      className="fixed inset-0 z-50 flex flex-col bg-[#161816] text-[#F5F0E6]"
    >
      {/* Top Reader Control Bar */}
      <header className="flex flex-wrap items-center justify-between gap-4 px-4 sm:px-6 py-3 bg-[#193D33] border-b border-[#B2945D]/30">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق القارئ"
            className="p-2 rounded-sm bg-[#122D25] hover:bg-[#245849] text-[#F5F0E6] transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h2 className="font-editorial text-lg sm:text-xl font-bold text-[#F5F0E6] truncate">
              {book.title}
            </h2>
            <p className="text-xs text-[#D4BE94] whitespace-nowrap">
              الكاتب جهاد{'\u00A0'}حجاج
            </p>
          </div>
        </div>

        {/* Center Page Navigation & Zoom Controls */}
        {!loading && !error && !useFallbackIframe && (
          <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
            {/* Page Controls */}
            <div className="flex items-center gap-1 bg-[#122D25] px-2 py-1 rounded-sm border border-[#B2945D]/20">
              <button
                type="button"
                onClick={() => goToPage(pageNumber - 1)}
                disabled={pageNumber <= 1}
                aria-label="الصفحة السابقة"
                className="p-1 disabled:opacity-40 hover:text-[#D4BE94] transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const parsed = parseInt(pageInput, 10);
                  if (!Number.isNaN(parsed)) goToPage(parsed);
                }}
                className="flex items-center gap-1 text-xs tabular-nums"
              >
                <span>صفحة</span>
                <input
                  type="text"
                  value={pageInput}
                  onChange={(e) => setPageInput(e.target.value)}
                  onBlur={() => {
                    const parsed = parseInt(pageInput, 10);
                    if (!Number.isNaN(parsed)) goToPage(parsed);
                    else setPageInput(String(pageNumber));
                  }}
                  aria-label="رقم الصفحة الحالية"
                  className="w-11 text-center bg-[#193D33] border border-[#B2945D]/40 rounded-sm py-0.5 text-[#F5F0E6]"
                />
                <span>من {numPages}</span>
              </form>
              <button
                type="button"
                onClick={() => goToPage(pageNumber + 1)}
                disabled={pageNumber >= numPages}
                aria-label="الصفحة التالية"
                className="p-1 disabled:opacity-40 hover:text-[#D4BE94] transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>

            {/* Zoom Controls */}
            <div className="flex items-center gap-1 bg-[#122D25] px-2 py-1 rounded-sm border border-[#B2945D]/20">
              <button
                type="button"
                onClick={() => setScale((s) => Math.max(0.6, Number((s - 0.2).toFixed(2))))}
                aria-label="تصغير الصفحة"
                className="p-1 hover:text-[#D4BE94] transition-colors"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setScale(1.2)}
                className="text-xs px-1.5 tabular-nums hover:text-[#D4BE94]"
              >
                {Math.round(scale * 100)}%
              </button>
              <button
                type="button"
                onClick={() => setScale((s) => Math.min(2.6, Number((s + 0.2).toFixed(2))))}
                aria-label="تكبير الصفحة"
                className="p-1 hover:text-[#D4BE94] transition-colors"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
            </div>

            {/* Search Toggle */}
            <button
              type="button"
              onClick={() => setSearchOpen((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-sm border transition-colors whitespace-nowrap shrink-0 ${
                searchOpen
                  ? 'bg-[#B2945D] text-[#193D33] border-[#B2945D] font-semibold'
                  : 'bg-[#122D25] text-[#F5F0E6] border-[#B2945D]/20 hover:border-[#B2945D]'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
              <span>بحث في النص</span>
            </button>
          </div>
        )}

        {/* Right Actions: Fullscreen & Authorized Download */}
        <div className="flex items-center gap-2 shrink-0">
          {book.allowDownload && onDownload && (
            <button
              type="button"
              onClick={() => onDownload(book)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#B2945D] text-[#193D33] hover:bg-[#D4BE94] rounded-sm transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>تحميل النسخة الرقمية</span>
            </button>
          )}
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'إنهاء ملء الشاشة' : 'ملء الشاشة'}
            className="p-2 rounded-sm bg-[#122D25] hover:bg-[#245849] text-[#F5F0E6] transition-colors shrink-0"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Collapsible Text Search Bar inside PDF */}
      {searchOpen && !useFallbackIframe && (
        <div className="bg-[#1E211E] border-b border-[#323732] px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <form onSubmit={handleTextSearch} className="flex items-center gap-2 flex-1 max-w-md">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث عن كلمة أو عبارة داخل صفحات الكتاب..."
              className="flex-1 bg-[#161816] border border-[#323732] rounded-sm px-3 py-1.5 text-xs text-[#F5F0E6] focus:outline-none focus:border-[#B2945D]"
            />
            <button
              type="submit"
              disabled={searchingText}
              className="px-3 py-1.5 text-xs font-medium bg-[#193D33] text-[#F5F0E6] hover:bg-[#245849] rounded-sm whitespace-nowrap shrink-0"
            >
              {searchingText ? 'جاري البحث...' : 'بحث'}
            </button>
          </form>

          {searchPerformed && !searchingText && (
            <div className="flex items-center gap-2 text-xs overflow-x-auto py-1">
              {searchMatches.length === 0 ? (
                <span className="text-[#D4BE94]">
                  لم يتم العثور على نتائج (قد يكون الملف مصوّراً غير نصي).
                </span>
              ) : (
                <>
                  <span className="text-[#D4BE94] whitespace-nowrap">
                    تم العثور في الصفحات:
                  </span>
                  {searchMatches.slice(0, 15).map((pg) => (
                    <button
                      key={pg}
                      type="button"
                      onClick={() => goToPage(pg)}
                      className={`px-2 py-0.5 rounded-sm tabular-nums ${
                        pageNumber === pg
                          ? 'bg-[#B2945D] text-[#193D33] font-bold'
                          : 'bg-[#252925] text-[#F5F0E6] hover:bg-[#323732]'
                      }`}
                    >
                      {pg}
                    </button>
                  ))}
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Main Reader Viewport (Retains Original PDF Page Direction & Layout) */}
      <div className="flex-1 overflow-auto flex items-start justify-center p-4 sm:p-8 select-none">
        {loading && (
          <div className="my-auto flex flex-col items-center gap-3 text-center">
            <Loader2 className="w-8 h-8 animate-spin text-[#B2945D]" />
            <p className="text-sm text-[#D4BE94]">جاري تحضير صفحات الكتاب للقراءة...</p>
          </div>
        )}

        {!loading && error && (
          <div className="my-auto max-w-md bg-[#1E211E] border border-red-800/60 p-6 rounded-sm text-center">
            <AlertCircle className="w-10 h-10 text-red-400 mx-auto mb-3" />
            <h3 className="font-editorial text-xl font-bold text-[#F5F0E6] mb-2">
              تعذر فتح ملف القراءة
            </h3>
            <p className="text-sm text-[#A6A8A0] mb-4">{error}</p>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium bg-[#193D33] text-[#F5F0E6] rounded-sm"
            >
              العودة إلى صفحة الكتاب
            </button>
          </div>
        )}

        {!loading && !error && useFallbackIframe && (
          <iframe
            src={`${pdfStreamUrl}#toolbar=${book.allowDownload ? '1' : '0'}`}
            title={`قارئ كتاب ${book.title}`}
            className="w-full h-full min-h-[75vh] bg-white rounded-sm border border-[#323732]"
          />
        )}

        {!loading && !error && !useFallbackIframe && (
          <div className="relative shadow-2xl bg-white rounded-sm overflow-hidden" dir="ltr">
            {renderingPage && (
              <div className="absolute inset-0 bg-black/15 flex items-center justify-center z-10">
                <Loader2 className="w-6 h-6 animate-spin text-[#193D33]" />
              </div>
            )}
            <canvas ref={canvasRef} className="block max-w-full h-auto" />
          </div>
        )}
      </div>

      {/* Bottom Subtle Status Bar */}
      <footer className="px-4 sm:px-6 py-2 bg-[#1E211E] border-t border-[#323732] flex items-center justify-between text-xs text-[#A6A8A0]">
        <span>المكتبة الرقمية — الكاتب جهاد{'\u00A0'}حجاج</span>
        <span>
          {book.allowDownload
            ? 'القراءة والتحميل متاحان بإذن المؤلف'
            : 'نسخة مخصصة للقراءة المباشرة عبر الموقع'}
        </span>
      </footer>
    </div>
  );
};

export default PdfReaderModal;
