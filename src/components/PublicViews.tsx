import { assetUrl, backendFetch } from '../lib/backend.ts';
import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Download,
  Library,
  Menu,
  Moon,
  Search,
  Share2,
  Sun,
  User,
  X,
  ArrowLeft,
  FolderOpen,
  Layers,
  Mail,
  MapPin,
  Phone,
  Check,
  ChevronDown,
  ExternalLink,
  FileText,
  Loader2,
  MessageCircle,
} from 'lucide-react';
import {
  ArticleItem,
  AuthorMilestone,
  AuthorProfileData,
  BookItem,
  CategoryItem,
  HomepageSectionConfig,
  SeriesItem,
  SiteSettingsData,
} from '../types/cms.ts';
import { BrandLogo } from './BrandLogo.tsx';
import { BookCard } from './BookCard.tsx';
import { AppLink } from './AppLink.tsx';
import type { PublicRoute } from '../lib/routes.ts';
import { buildFaqItems } from '../lib/faq.ts';
import { formatBookHeading } from '../lib/seo.ts';
import {
  BIBLIOGRAPHY_ENTRIES,
  BIBLIOGRAPHY_INTRO,
  BIBLIOGRAPHY_METHOD,
} from '../lib/bibliography.ts';

export type { PublicRoute };

interface PublicLayoutProps {
  route: PublicRoute;
  onNavigate: (route: PublicRoute) => void;
  onOpenAdmin: () => void;
  onReadBook: (book: BookItem) => void;
  onDownloadBook: (book: BookItem) => void;
  settings: SiteSettingsData;
  authorProfile: AuthorProfileData;
  categories: CategoryItem[];
  series: SeriesItem[];
  books: BookItem[];
  articles: ArticleItem[];
  detailBook: BookItem | null;
  detailLoading: boolean;
  detailError: string | null;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  isAdminLoggedIn: boolean;
}

export const PublicViews: React.FC<PublicLayoutProps> = ({
  route,
  onNavigate,
  onOpenAdmin,
  onReadBook,
  onDownloadBook,
  settings,
  authorProfile,
  categories,
  series,
  books,
  articles,
  detailBook,
  detailLoading,
  detailError,
  darkMode,
  onToggleDarkMode,
  isAdminLoggedIn,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  // Library Filter States
  const [searchQuery, setSearchQuery] = useState(
    route.page === 'books' && route.search ? route.search : ''
  );
  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string>(
    route.page === 'books' && route.categorySlug ? route.categorySlug : 'all'
  );
  const [selectedSeriesSlug, setSelectedSeriesSlug] = useState<string>('all');
  const [sortBy, setSortBy] = useState<
    'newest' | 'oldest' | 'alphabetical' | 'most_viewed' | 'most_read' | 'most_downloaded'
  >('newest');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const BOOKS_PER_PAGE = 12;

  // Contact form local feedback state
  const [contactForm, setContactForm] = useState({ name: '', email: '', subject: '', message: '' });
  const [contactSubmitted, setContactSubmitted] = useState(false);

  // Footer Newsletter Subscription state
  const [newsletterName, setNewsletterName] = useState('');
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterLoading, setNewsletterLoading] = useState(false);
  const [newsletterFeedback, setNewsletterFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const handleNewsletterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = newsletterEmail.trim();
    if (!trimmedEmail) {
      setNewsletterFeedback({ type: 'error', text: 'يرجى إدخال بريدك الإلكتروني أولاً.' });
      return;
    }

    setNewsletterLoading(true);
    setNewsletterFeedback(null);
    try {
      const res = await backendFetch('/api/public/newsletter/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: trimmedEmail,
          name: newsletterName.trim() || null,
          sourcePath: typeof window !== 'undefined' ? window.location.pathname : '/',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'تعذر تسجيل الاشتراك في القائمة البريدية.');
      }
      setNewsletterFeedback({
        type: 'success',
        text:
          data.message ||
          'تم اشتراكك بنجاح! ستصلك تنبيهات أحدث إصدارات الكاتب جهاد حجاج.',
      });
      if (data.status !== 'already_subscribed') {
        setNewsletterEmail('');
        setNewsletterName('');
      }
    } catch (err: any) {
      setNewsletterFeedback({
        type: 'error',
        text: err.message || 'حدث خطأ أثناء التسجيل، يرجى المحاولة مرة أخرى.',
      });
    } finally {
      setNewsletterLoading(false);
    }
  };

  // Sync category slug when route changes
  React.useEffect(() => {
    if (route.page === 'books') {
      setSelectedCategorySlug(route.categorySlug || 'all');
      if (route.search !== undefined) setSearchQuery(route.search);
      setCurrentPage(1);
    }
  }, [route]);

  const sectionsConfig: HomepageSectionConfig[] = useMemo(() => {
    try {
      const parsed = JSON.parse(settings.sectionsConfigJson || '[]');
      if (Array.isArray(parsed) && parsed.length > 0) {
        return [...parsed].sort((a, b) => a.order - b.order);
      }
    } catch {
      // Fallback
    }
    return [
      { id: 'hero', title: 'القسم الترحيبي', visible: true, order: 1 },
      { id: 'featured_books', title: 'مؤلفات مختارة', visible: true, order: 2 },
      { id: 'latest_books', title: 'أحدث الإصدارات', visible: true, order: 3 },
      { id: 'categories', title: 'أقسام المكتبة', visible: true, order: 4 },
      { id: 'featured_series', title: 'السلاسل الكاملة', visible: true, order: 5 },
      { id: 'about_author', title: 'عن الكاتب', visible: true, order: 6 },
    ];
  }, [settings.sectionsConfigJson]);

  const socialLinks: Record<string, string> = useMemo(() => {
    try {
      return JSON.parse(settings.socialLinksJson || '{}');
    } catch {
      return {};
    }
  }, [settings.socialLinksJson]);

  const milestones: AuthorMilestone[] = useMemo(() => {
    try {
      return JSON.parse(authorProfile.milestonesJson || '[]');
    } catch {
      return [];
    }
  }, [authorProfile.milestonesJson]);

  const achievements: string[] = useMemo(() => {
    try {
      return JSON.parse(authorProfile.achievementsJson || '[]');
    } catch {
      return [];
    }
  }, [authorProfile.achievementsJson]);

  const faqItems = useMemo(() => {
    const visibleCategoryNames = categories
      .filter((c) => c.isVisible !== false && !c.isArchived)
      .map((c) => c.name);
    return buildFaqItems(visibleCategoryNames);
  }, [categories]);

  const featuredBooks = useMemo(() => {
    const explicitFeatured = books
      .filter((b) => b.isFeatured)
      .sort((a, b) => b.featuredPriority - a.featuredPriority);
    return explicitFeatured.length > 0 ? explicitFeatured.slice(0, 8) : books.slice(0, 4);
  }, [books]);

  const latestBooks = useMemo(() => {
    return [...books]
      .sort((a, b) => (b.publicationYear || 0) - (a.publicationYear || 0) || b.id - a.id)
      .slice(0, 8);
  }, [books]);

  const activeSearch = route.page === 'books' ? searchQuery.trim() : '';
  const [searchResult, setSearchResult] = useState<{
    query: string;
    ids: Set<number> | null;
  } | null>(null);
  const currentSearchResult = searchResult?.query === activeSearch ? searchResult : null;
  const searchPending = Boolean(activeSearch && !currentSearchResult);
  const searchFailed = currentSearchResult?.ids === null;

  useEffect(() => {
    if (!activeSearch) {
      setSearchResult(null);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({ q: activeSearch });
        const response = await backendFetch(`/api/public/books?${params}`, { signal: controller.signal });
        if (!response.ok) throw new Error('Book search failed');
        const { bookIds } = (await response.json()) as { bookIds: number[] };
        if (!controller.signal.aborted) {
          setSearchResult({ query: activeSearch, ids: new Set(bookIds) });
        }
      } catch {
        if (!controller.signal.aborted) {
          setSearchResult({ query: activeSearch, ids: null });
        }
      }
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [activeSearch, books]);

  const filteredBooks = useMemo(() => {
    let list = [...books];

    if (selectedCategorySlug !== 'all') {
      list = list.filter((b) =>
        b.categories?.some((c) => c.slug === selectedCategorySlug)
      );
    }

    if (selectedSeriesSlug !== 'all') {
      list = list.filter((b) =>
        b.seriesLinks?.some((s) => s.seriesSlug === selectedSeriesSlug)
      );
    }

    if (activeSearch) {
      list = list.filter((book) => currentSearchResult?.ids?.has(book.id));
    }

    list.sort((a, b) => {
      if (sortBy === 'newest') {
        return (b.publicationYear || 0) - (a.publicationYear || 0) || b.id - a.id;
      }
      if (sortBy === 'oldest') {
        return (a.publicationYear || 9999) - (b.publicationYear || 9999) || a.id - b.id;
      }
      if (sortBy === 'alphabetical') {
        return a.title.localeCompare(b.title, 'ar');
      }
      if (sortBy === 'most_viewed') {
        return b.viewCount - a.viewCount;
      }
      if (sortBy === 'most_read') {
        return b.readerOpenCount - a.readerOpenCount;
      }
      if (sortBy === 'most_downloaded') {
        return b.downloadCount - a.downloadCount;
      }
      return 0;
    });

    return list;
  }, [books, selectedCategorySlug, selectedSeriesSlug, activeSearch, currentSearchResult, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredBooks.length / BOOKS_PER_PAGE));
  const paginatedBooks = filteredBooks.slice(
    (currentPage - 1) * BOOKS_PER_PAGE,
    currentPage * BOOKS_PER_PAGE
  );

  const handleCopyBookLink = (slug: string) => {
    const url = `${window.location.origin}/book/${encodeURIComponent(slug)}`;
    navigator.clipboard?.writeText(url);
    setCopiedSlug(slug);
    setTimeout(() => setCopiedSlug(null), 2500);
  };

  const portraitSource = authorProfile.portraitUrl || settings.portraitUrl || null;

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F0E6] dark:bg-[#161816] text-[#262724] dark:text-[#F2EFE9]">
      {/* Top Bar Contract: 3 Zones (1: Brand Logo, 2: Concise Nav Links, 3: 1 Primary Action) */}
      <header className="sticky top-0 z-30 bg-[#FAF7F0]/95 dark:bg-[#1E211E]/95 backdrop-blur-sm border-b border-[#DDD5C4] dark:border-[#323732]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between gap-8">
          {/* Zone 1: Single Brand Wordmark (keeping جهاد حجاج strictly together) */}
          <BrandLogo
            variant="inline"
            href="/"
            onClick={() => onNavigate({ page: 'home' })}
          />

          {/* Zone 2: 4–5 Clean Single-Line Text Navigation Links */}
          <nav
            aria-label="التنقل الرئيسي"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#5C5D57] dark:text-[#A6A8A0]"
          >
            <AppLink
              route={{ page: 'home' }}
              onNavigate={onNavigate}
              className={`hover:text-[#193D33] dark:hover:text-[#C8AA72] transition-colors whitespace-nowrap shrink-0 py-1 ${
                route.page === 'home'
                  ? 'text-[#193D33] dark:text-[#C8AA72] font-semibold border-b-2 border-[#193D33] dark:border-[#C8AA72]'
                  : ''
              }`}
            >
              الرئيسية
            </AppLink>
            <AppLink
              route={{ page: 'books' }}
              onNavigate={onNavigate}
              className={`hover:text-[#193D33] dark:hover:text-[#C8AA72] transition-colors whitespace-nowrap shrink-0 py-1 ${
                route.page === 'books' || route.page === 'book_detail'
                  ? 'text-[#193D33] dark:text-[#C8AA72] font-semibold border-b-2 border-[#193D33] dark:border-[#C8AA72]'
                  : ''
              }`}
            >
              المؤلفات
            </AppLink>
            <AppLink
              route={{ page: 'bibliography' }}
              onNavigate={onNavigate}
              className={`hover:text-[#193D33] dark:hover:text-[#C8AA72] transition-colors whitespace-nowrap shrink-0 py-1 ${
                route.page === 'bibliography'
                  ? 'text-[#193D33] dark:text-[#C8AA72] font-semibold border-b-2 border-[#193D33] dark:border-[#C8AA72]'
                  : ''
              }`}
            >
              فهرس المؤلفات
            </AppLink>
            <AppLink
              route={{ page: 'about' }}
              onNavigate={onNavigate}
              className={`hover:text-[#193D33] dark:hover:text-[#C8AA72] transition-colors whitespace-nowrap shrink-0 py-1 ${
                route.page === 'about'
                  ? 'text-[#193D33] dark:text-[#C8AA72] font-semibold border-b-2 border-[#193D33] dark:border-[#C8AA72]'
                  : ''
              }`}
            >
              عن الكاتب
            </AppLink>
            {settings.archivePublicEnabled && (
              <AppLink
                route={{ page: 'archive' }}
                onNavigate={onNavigate}
                className={`hover:text-[#193D33] dark:hover:text-[#C8AA72] transition-colors whitespace-nowrap shrink-0 py-1 ${
                  route.page === 'archive'
                    ? 'text-[#193D33] dark:text-[#C8AA72] font-semibold border-b-2 border-[#193D33] dark:border-[#C8AA72]'
                    : ''
                }`}
              >
                الأرشيف الصحفي
              </AppLink>
            )}
            <AppLink
              route={{ page: 'contact' }}
              onNavigate={onNavigate}
              className={`hover:text-[#193D33] dark:hover:text-[#C8AA72] transition-colors whitespace-nowrap shrink-0 py-1 ${
                route.page === 'contact'
                  ? 'text-[#193D33] dark:text-[#C8AA72] font-semibold border-b-2 border-[#193D33] dark:border-[#C8AA72]'
                  : ''
              }`}
            >
              تواصل معنا
            </AppLink>
          </nav>

          {/* Zone 3: 1 Primary Action + Mobile Menu Trigger */}
          <div className="flex items-center gap-3 shrink-0">
            <AppLink
              route={{ page: 'books' }}
              onNavigate={onNavigate}
              className="px-4 py-2 text-xs sm:text-sm font-medium bg-[#193D33] text-[#F5F0E6] hover:bg-[#122D25] rounded-sm transition-colors whitespace-nowrap shrink-0"
            >
              تصفح المكتبة
            </AppLink>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="القائمة الرئيسية"
              className="md:hidden p-2 text-[#262724] dark:text-[#F2EFE9] border border-[#DDD5C4] dark:border-[#323732] rounded-sm"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer Navigation */}
        {mobileMenuOpen && (
          <div className="md:hidden bg-[#FAF7F0] dark:bg-[#1E211E] border-b border-[#DDD5C4] dark:border-[#323732] px-4 py-4 space-y-2">
            <AppLink
              route={{ page: 'home' }}
              onNavigate={onNavigate}
              onClick={() => setMobileMenuOpen(false)}
              className="block w-full text-right px-3 py-2 text-sm font-medium rounded-sm hover:bg-[#EFE9DC] dark:hover:bg-[#252925]"
            >
              الرئيسية
            </AppLink>
            <AppLink
              route={{ page: 'books' }}
              onNavigate={onNavigate}
              onClick={() => setMobileMenuOpen(false)}
              className="block w-full text-right px-3 py-2 text-sm font-medium rounded-sm hover:bg-[#EFE9DC] dark:hover:bg-[#252925]"
            >
              المؤلفات والمكتبة الرقمية
            </AppLink>
            <AppLink
              route={{ page: 'bibliography' }}
              onNavigate={onNavigate}
              onClick={() => setMobileMenuOpen(false)}
              className="block w-full text-right px-3 py-2 text-sm font-medium rounded-sm hover:bg-[#EFE9DC] dark:hover:bg-[#252925]"
            >
              فهرس المؤلفات الموثّق
            </AppLink>
            <AppLink
              route={{ page: 'series_list' }}
              onNavigate={onNavigate}
              onClick={() => setMobileMenuOpen(false)}
              className="block w-full text-right px-3 py-2 text-sm font-medium rounded-sm hover:bg-[#EFE9DC] dark:hover:bg-[#252925]"
            >
              سلاسل الكتب
            </AppLink>
            <AppLink
              route={{ page: 'about' }}
              onNavigate={onNavigate}
              onClick={() => setMobileMenuOpen(false)}
              className="block w-full text-right px-3 py-2 text-sm font-medium rounded-sm hover:bg-[#EFE9DC] dark:hover:bg-[#252925]"
            >
              عن الكاتب جهاد{'\u00A0'}حجاج
            </AppLink>
            {settings.archivePublicEnabled && (
              <AppLink
                route={{ page: 'archive' }}
                onNavigate={onNavigate}
                onClick={() => setMobileMenuOpen(false)}
                className="block w-full text-right px-3 py-2 text-sm font-medium rounded-sm hover:bg-[#EFE9DC] dark:hover:bg-[#252925]"
              >
                الأرشيف الصحفي
              </AppLink>
            )}
            <AppLink
              route={{ page: 'contact' }}
              onNavigate={onNavigate}
              onClick={() => setMobileMenuOpen(false)}
              className="block w-full text-right px-3 py-2 text-sm font-medium rounded-sm hover:bg-[#EFE9DC] dark:hover:bg-[#252925]"
            >
              تواصل معنا
            </AppLink>
            <div className="pt-2 border-t border-[#DDD5C4] dark:border-[#323732] flex items-center justify-end">
              <button
                type="button"
                onClick={onToggleDarkMode}
                className="inline-flex items-center gap-1.5 text-xs text-[#5C5D57] dark:text-[#A6A8A0] py-1"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                <span>{darkMode ? 'الوضع النهاري' : 'الوضع الليلي'}</span>
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Main Content Area */}
      <main className="flex-1">
        {/* ==================== 1. HOMEPAGE ==================== */}
        {route.page === 'home' && (
          <div>
            {sectionsConfig
              .filter((sec) => sec.visible)
              .map((section) => {
                if (section.id === 'hero') {
                  return (
                    <section
                      key="hero"
                      className="relative bg-[#193D33] text-[#F5F0E6] border-b border-[#B2945D]/30 py-14 sm:py-20 lg:py-24"
                    >
                      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
                          {/* Right Column (RTL): Editorial Brand & Intro */}
                          <div className="lg:col-span-7 flex flex-col justify-center">
                            <p className="text-xs sm:text-sm text-[#D4BE94] mb-3 tracking-normal">
                              {settings.authorTitle || 'كاتب صحفي ومفكر إسلامي'}
                            </p>

                            <h1 className="font-editorial text-4xl sm:text-5xl lg:text-6xl font-bold text-[#F5F0E6] leading-tight">
                              الكاتب{' '}
                              <span className="whitespace-nowrap">
                                جهاد{'\u00A0'}حجاج
                              </span>
                            </h1>

                            <div className="w-20 h-px bg-[#B2945D] my-6" />

                            <p className="text-base sm:text-lg text-[#F5F0E6]/90 leading-relaxed max-w-2xl">
                              {settings.heroIntro}
                            </p>

                            {/* Quick Search Bar in Hero */}
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                onNavigate({ page: 'books', search: searchQuery });
                              }}
                              className="mt-8 max-w-xl flex items-center bg-[#122D25] border border-[#B2945D]/40 rounded-sm overflow-hidden focus-within:border-[#D4BE94]"
                            >
                              <div className="pr-3.5 pl-2 text-[#D4BE94]">
                                <Search className="w-4 h-4" />
                              </div>
                              <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="ابحث في مؤلفات الكاتب جهاد حجاج بالعنوان أو الموضوع..."
                                aria-label="ابحث في مؤلفات الكاتب جهاد حجاج"
                                className="flex-1 bg-transparent py-3 px-2 text-sm text-[#F5F0E6] placeholder-[#D4BE94]/60 focus:outline-none"
                              />
                              <button
                                type="submit"
                                className="px-5 py-3 text-xs sm:text-sm font-semibold bg-[#B2945D] text-[#193D33] hover:bg-[#D4BE94] transition-colors whitespace-nowrap shrink-0"
                              >
                                بحث في المكتبة
                              </button>
                            </form>

                            {/* Hero CTAs */}
                            <div className="mt-8 flex flex-wrap items-center gap-4">
                              <AppLink
                                route={{ page: 'books' }}
                                onNavigate={onNavigate}
                                className="px-6 py-3 text-sm font-semibold bg-[#F5F0E6] text-[#193D33] hover:bg-[#EFE9DC] rounded-sm transition-colors whitespace-nowrap shrink-0"
                              >
                                {settings.heroPrimaryCta || 'استكشف المؤلفات'}
                              </AppLink>
                              <AppLink
                                route={{ page: 'about' }}
                                onNavigate={onNavigate}
                                className="px-6 py-3 text-sm font-medium border border-[#D4BE94]/60 text-[#F5F0E6] hover:bg-[#122D25] rounded-sm transition-colors whitespace-nowrap shrink-0"
                              >
                                {settings.heroSecondaryCta || 'عن الكاتب'}
                              </AppLink>
                            </div>
                          </div>

                          {/* Left Column (RTL): Replaceable Authentic Author Portrait Frame */}
                          <div className="lg:col-span-5 flex items-stretch">
                            <div className="w-full bg-[#122D25] border border-[#B2945D]/40 p-6 sm:p-8 rounded-sm flex flex-col justify-between">
                              {portraitSource ? (
                                <div className="relative flex-1 min-h-[300px] overflow-hidden rounded-sm border border-[#B2945D]/30">
                                  <img
                                    src={assetUrl(portraitSource)}
                                    alt="الكاتب جهاد حجاج"
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover"
                                  />
                                </div>
                              ) : (
                                <div className="flex-1 min-h-[280px] border border-[#B2945D]/25 p-6 flex flex-col items-center justify-center text-center">
                                  <div className="w-20 h-20 rounded-full border border-[#B2945D]/50 flex items-center justify-center text-[#D4BE94] mb-4">
                                    <User className="w-9 h-9 stroke-[1.25]" />
                                  </div>
                                  <p className="text-xs text-[#D4BE94] mb-1">
                                    الموقع الشخصي الرسمي
                                  </p>
                                  <h2 className="font-editorial text-2xl sm:text-3xl font-bold text-[#F5F0E6] whitespace-nowrap">
                                    للكاتب جهاد{'\u00A0'}حجاج
                                  </h2>
                                  <p className="text-xs text-[#D4BE94]/80 mt-2 max-w-xs leading-relaxed">
                                    {settings.authorTitle || 'كاتب صحفي ومفكر إسلامي'}
                                  </p>
                                </div>
                              )}

                              <div className="pt-4 mt-4 border-t border-[#B2945D]/25 flex items-center justify-between text-xs text-[#D4BE94] tabular-nums">
                                <span>المكتبة الرقمية المعتمدة</span>
                                <span>
                                  {books.length > 0
                                    ? `${books.length} مؤلف منشور`
                                    : `${categories.length} أقسام موضوعية`}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </section>
                  );
                }

                if (section.id === 'featured_books') {
                  return (
                    <section
                      key="featured_books"
                      className="py-16 sm:py-20 border-b border-[#DDD5C4] dark:border-[#323732]"
                    >
                      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                        <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
                          <div>
                            <p className="text-xs text-[#193D33] dark:text-[#C8AA72] font-medium mb-1">
                              مختارات من المكتبة
                            </p>
                            <h2 className="font-editorial text-3xl sm:text-4xl font-bold">
                              مؤلفات مختارة
                            </h2>
                          </div>
                          <AppLink
                            route={{ page: 'books' }}
                            onNavigate={onNavigate}
                            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#193D33] dark:text-[#C8AA72] hover:underline whitespace-nowrap shrink-0"
                          >
                            <span>عرض جميع المؤلفات</span>
                            <ArrowLeft className="w-4 h-4" />
                          </AppLink>
                        </div>

                        {featuredBooks.length > 0 ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                            {featuredBooks.map((book) => (
                              <BookCard
                                key={book.id}
                                book={book}
                                onSelectBook={(slug) =>
                                  onNavigate({ page: 'book_detail', slug })
                                }
                                onReadBook={onReadBook}
                                onDownloadBook={onDownloadBook}
                              />
                            ))}
                          </div>
                        ) : (
                          <div className="bg-[#FAF7F0] dark:bg-[#1E211E] border border-[#DDD5C4] dark:border-[#323732] rounded-sm p-8 sm:p-12 text-center max-w-2xl mx-auto">
                            <Library className="w-10 h-10 text-[#193D33] dark:text-[#C8AA72] mx-auto mb-3 stroke-[1.5]" />
                            <h3 className="font-editorial text-2xl font-bold mb-2">
                              المكتبة الرقمية قيد التجهيز
                            </h3>
                            <p className="text-sm text-[#5C5D57] dark:text-[#A6A8A0] leading-relaxed mb-6">
                              سيتم نشر مؤلفات الكاتب جهاد{'\u00A0'}حجاج هنا قريبًا، تابعونا.
                            </p>
                          </div>
                        )}
                      </div>
                    </section>
                  );
                }

                if (section.id === 'latest_books' && latestBooks.length > 0) {
                  return (
                    <section
                      key="latest_books"
                      className="py-16 sm:py-20 bg-[#FAF7F0] dark:bg-[#1E211E] border-b border-[#DDD5C4] dark:border-[#323732]"
                    >
                      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                        <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
                          <div>
                            <p className="text-xs text-[#193D33] dark:text-[#C8AA72] font-medium mb-1">
                              الإصدارات الحديثة
                            </p>
                            <h2 className="font-editorial text-3xl sm:text-4xl font-bold">
                              أحدث المؤلفات المنشورة
                            </h2>
                          </div>
                          <AppLink
                            route={{ page: 'books' }}
                            onNavigate={onNavigate}
                            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#193D33] dark:text-[#C8AA72] hover:underline whitespace-nowrap shrink-0"
                          >
                            <span>تصفح الفهرس الكامل</span>
                            <ArrowLeft className="w-4 h-4" />
                          </AppLink>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                          {latestBooks.map((book) => (
                            <BookCard
                              key={book.id}
                              book={book}
                              onSelectBook={(slug) =>
                                onNavigate({ page: 'book_detail', slug })
                              }
                              onReadBook={onReadBook}
                              onDownloadBook={onDownloadBook}
                            />
                          ))}
                        </div>
                      </div>
                    </section>
                  );
                }

                if (section.id === 'categories') {
                  return (
                    <section
                      key="categories"
                      className="py-16 sm:py-20 border-b border-[#DDD5C4] dark:border-[#323732]"
                    >
                      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                        <div className="mb-10">
                          <p className="text-xs text-[#193D33] dark:text-[#C8AA72] font-medium mb-1">
                            التصنيف الموضوعي
                          </p>
                          <h2 className="font-editorial text-3xl sm:text-4xl font-bold">
                            استكشف أقسام المكتبة
                          </h2>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                          {categories.map((cat) => (
                            <AppLink
                              key={cat.id}
                              route={{ page: 'books', categorySlug: cat.slug }}
                              onNavigate={onNavigate}
                              className="group text-right p-6 bg-[#FAF7F0] dark:bg-[#1E211E] border border-[#DDD5C4] dark:border-[#323732] hover:border-[#193D33] dark:hover:border-[#C8AA72] rounded-sm transition-colors flex flex-col justify-between"
                            >
                              <div>
                                <div className="flex items-center justify-between gap-2 mb-2">
                                  <h3 className="font-editorial text-2xl font-bold text-[#262724] dark:text-[#F2EFE9] group-hover:text-[#193D33] dark:group-hover:text-[#C8AA72] transition-colors">
                                    {cat.name}
                                  </h3>
                                  <span className="text-xs text-[#5C5D57] dark:text-[#A6A8A0] tabular-nums whitespace-nowrap">
                                    {cat.bookCount || 0} كتاب
                                  </span>
                                </div>
                                {cat.description && (
                                  <p className="text-sm text-[#5C5D57] dark:text-[#A6A8A0] leading-relaxed line-clamp-2">
                                    {cat.description}
                                  </p>
                                )}
                              </div>
                              <div className="mt-4 pt-3 border-t border-[#DDD5C4]/60 dark:border-[#323732] flex items-center justify-between text-xs font-medium text-[#193D33] dark:text-[#C8AA72]">
                                <span>استعراض مؤلفات القسم</span>
                                <ArrowLeft className="w-3.5 h-3.5" />
                              </div>
                            </AppLink>
                          ))}
                        </div>
                      </div>
                    </section>
                  );
                }

                if (section.id === 'featured_series' && series.length > 0) {
                  return (
                    <section
                      key="featured_series"
                      className="py-16 sm:py-20 bg-[#FAF7F0] dark:bg-[#1E211E] border-b border-[#DDD5C4] dark:border-[#323732]"
                    >
                      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                        <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
                          <div>
                            <p className="text-xs text-[#193D33] dark:text-[#C8AA72] font-medium mb-1">
                              المجموعات الكاملة
                            </p>
                            <h2 className="font-editorial text-3xl sm:text-4xl font-bold">
                              السلاسل والموسوعات
                            </h2>
                          </div>
                          <AppLink
                            route={{ page: 'series_list' }}
                            onNavigate={onNavigate}
                            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#193D33] dark:text-[#C8AA72] hover:underline whitespace-nowrap shrink-0"
                          >
                            <span>جميع السلاسل</span>
                            <ArrowLeft className="w-4 h-4" />
                          </AppLink>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          {series.slice(0, 4).map((s) => (
                            <div
                              key={s.id}
                              className="p-6 bg-[#F5F0E6] dark:bg-[#161816] border border-[#DDD5C4] dark:border-[#323732] rounded-sm flex flex-col justify-between"
                            >
                              <div>
                                <div className="text-xs text-[#5C5D57] dark:text-[#A6A8A0] mb-1 tabular-nums">
                                  سلسلة مؤلفات · {s.bookCount || 0} أجزاء
                                </div>
                                <h3 className="font-editorial text-2xl font-bold mb-2">
                                  {s.title}
                                </h3>
                                {s.description && (
                                  <p className="text-sm text-[#5C5D57] dark:text-[#A6A8A0] leading-relaxed mb-4">
                                    {s.description}
                                  </p>
                                )}
                              </div>
                              <div className="pt-4 border-t border-[#DDD5C4] dark:border-[#323732] flex justify-end">
                                <AppLink
                                  route={{ page: 'series_detail', slug: s.slug }}
                                  onNavigate={onNavigate}
                                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#193D33] dark:text-[#C8AA72] hover:underline"
                                >
                                  <span>تصفح أجزاء السلسلة</span>
                                  <ArrowLeft className="w-3.5 h-3.5" />
                                </AppLink>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </section>
                  );
                }

                if (section.id === 'about_author') {
                  return (
                    <section key="about_author" className="py-16 sm:py-20">
                      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
                        <div className="bg-[#FAF7F0] dark:bg-[#1E211E] border border-[#DDD5C4] dark:border-[#323732] p-8 sm:p-12 rounded-sm">
                          <p className="text-xs text-[#193D33] dark:text-[#C8AA72] font-medium mb-2">
                            نبذة تعريفية
                          </p>
                          <h2 className="font-editorial text-3xl sm:text-4xl font-bold mb-4">
                            عن الكاتب{' '}
                            <span className="whitespace-nowrap">
                              جهاد{'\u00A0'}حجاج
                            </span>
                          </h2>
                          <p className="text-base sm:text-lg text-[#262724] dark:text-[#F2EFE9] leading-relaxed mb-6 max-w-3xl">
                            {authorProfile.shortBio}
                          </p>
                          <AppLink
                            route={{ page: 'about' }}
                            onNavigate={onNavigate}
                            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-medium bg-[#193D33] text-[#F5F0E6] hover:bg-[#122D25] rounded-sm transition-colors"
                          >
                            <span>قراءة السيرة الذاتية الكاملة</span>
                            <ArrowLeft className="w-4 h-4" />
                          </AppLink>
                        </div>
                      </div>
                    </section>
                  );
                }

                return null;
              })}
          </div>
        )}

        {/* ==================== 2. DIGITAL LIBRARY (/books) ==================== */}
        {route.page === 'books' && (() => {
          const activeCategory =
            selectedCategorySlug !== 'all'
              ? categories.find((c) => c.slug === selectedCategorySlug) || null
              : null;

          return (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
            {/* Page Header */}
            <div className="mb-8 pb-6 border-b border-[#DDD5C4] dark:border-[#323732]">
              <p className="text-xs text-[#193D33] dark:text-[#C8AA72] font-medium mb-1">
                المكتبة الرقمية الشاملة
              </p>
              <h1 className="font-editorial text-3xl sm:text-4xl font-bold">
                {activeCategory ? (
                  activeCategory.name
                ) : (
                  <>
                    مؤلفات الكاتب{' '}
                    <span className="whitespace-nowrap">جهاد{'\u00A0'}حجاج</span>
                  </>
                )}
              </h1>
              <p className="text-sm text-[#5C5D57] dark:text-[#A6A8A0] mt-2 max-w-2xl">
                {activeCategory?.description ||
                  'تصفح جميع الكتب والمؤلفات المنشورة، أو ابحث بالعنوان أو الكلمات المفتاحية مع إمكانية القراءة المباشرة والتحميل.'}
              </p>
            </div>

            {/* Search & Filter Controls Bar */}
            <div className="bg-[#FAF7F0] dark:bg-[#1E211E] border border-[#DDD5C4] dark:border-[#323732] p-4 sm:p-5 rounded-sm mb-8 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                {/* Search Input */}
                <div className="md:col-span-5 relative">
                  <label htmlFor="library-search" className="sr-only">
                    البحث في الكتب
                  </label>
                  <Search className="w-4 h-4 text-[#5C5D57] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="library-search"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setCurrentPage(1);
                    }}
                    placeholder="ابحث بعنوان الكتاب، الموضوع، أو الوصف..."
                    className="w-full pr-10 pl-4 py-2.5 text-sm bg-[#F5F0E6] dark:bg-[#161816] border border-[#DDD5C4] dark:border-[#323732] rounded-sm focus:outline-none focus:border-[#193D33]"
                  />
                </div>

                {/* Category Select */}
                <div className="md:col-span-3">
                  <label htmlFor="category-filter" className="sr-only">
                    تصفية حسب القسم
                  </label>
                  <select
                    id="category-filter"
                    value={selectedCategorySlug}
                    onChange={(e) => {
                      setSelectedCategorySlug(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="w-full px-3 py-2.5 text-sm bg-[#F5F0E6] dark:bg-[#161816] border border-[#DDD5C4] dark:border-[#323732] rounded-sm focus:outline-none focus:border-[#193D33]"
                  >
                    <option value="all">جميع الأقسام ({books.length})</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.slug}>
                        {c.name} ({c.bookCount || 0})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Series Select */}
                <div className="md:col-span-2">
                  <label htmlFor="series-filter" className="sr-only">
                    تصفية حسب السلسلة
                  </label>
                  <select
                    id="series-filter"
                    value={selectedSeriesSlug}
                    onChange={(e) => {
                      setSelectedSeriesSlug(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="w-full px-3 py-2.5 text-sm bg-[#F5F0E6] dark:bg-[#161816] border border-[#DDD5C4] dark:border-[#323732] rounded-sm focus:outline-none focus:border-[#193D33]"
                  >
                    <option value="all">كل السلاسل</option>
                    {series.map((s) => (
                      <option key={s.id} value={s.slug}>
                        {s.title}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Sort Select */}
                <div className="md:col-span-2">
                  <label htmlFor="sort-books" className="sr-only">
                    ترتيب النتائج
                  </label>
                  <select
                    id="sort-books"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as any)}
                    className="w-full px-3 py-2.5 text-sm bg-[#F5F0E6] dark:bg-[#161816] border border-[#DDD5C4] dark:border-[#323732] rounded-sm focus:outline-none focus:border-[#193D33]"
                  >
                    <option value="newest">الأحدث نشراً</option>
                    <option value="oldest">الأقدم نشراً</option>
                    <option value="alphabetical">الترتيب الأبجدي</option>
                    <option value="most_viewed">الأكثر مشاهدة</option>
                    <option value="most_read">الأكثر فتحاً للقراءة</option>
                    <option value="most_downloaded">الأكثر تحميلاً</option>
                  </select>
                </div>
              </div>

              {/* Interactive Category Filter Links */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 pt-1">
                <AppLink
                  route={{ page: 'books' }}
                  onNavigate={onNavigate}
                  onClick={() => {
                    setSelectedCategorySlug('all');
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 ${
                    selectedCategorySlug === 'all'
                      ? 'bg-[#193D33] text-[#F5F0E6]'
                      : 'bg-[#EFE9DC] dark:bg-[#252925] text-[#262724] dark:text-[#F2EFE9] hover:bg-[#DDD5C4]'
                  }`}
                >
                  الكل
                </AppLink>
                {categories.map((c) => (
                  <AppLink
                    key={c.id}
                    route={{ page: 'books', categorySlug: c.slug }}
                    onNavigate={onNavigate}
                    onClick={() => {
                      setSelectedCategorySlug(c.slug);
                      setCurrentPage(1);
                    }}
                    className={`px-3 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 ${
                      selectedCategorySlug === c.slug
                        ? 'bg-[#193D33] text-[#F5F0E6]'
                        : 'bg-[#EFE9DC] dark:bg-[#252925] text-[#262724] dark:text-[#F2EFE9] hover:bg-[#DDD5C4]'
                    }`}
                  >
                    {c.name}
                  </AppLink>
                ))}
              </div>
            </div>

            {/* Results Summary */}
            <div className="flex items-center justify-between text-xs text-[#5C5D57] dark:text-[#A6A8A0] mb-6 tabular-nums">
              <span role="status">
                {searchPending ? 'جاري البحث في الكتب…'
                  : searchFailed ? 'تعذر البحث في الكتب. جرّب تاني.'
                  : `إجمالي النتائج المطابقة: ${filteredBooks.length} كتاب`}
              </span>
              {(searchQuery || selectedCategorySlug !== 'all' || selectedSeriesSlug !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCategorySlug('all');
                    setSelectedSeriesSlug('all');
                    setCurrentPage(1);
                  }}
                  className="text-[#193D33] dark:text-[#C8AA72] hover:underline"
                >
                  إعادة ضبط الفلاتر
                </button>
              )}
            </div>

            {/* Books Grid or Empty State */}
            {searchPending || searchFailed ? null : paginatedBooks.length > 0 ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                  {paginatedBooks.map((book) => (
                    <BookCard
                      key={book.id}
                      book={book}
                      onSelectBook={(slug) =>
                        onNavigate({ page: 'book_detail', slug })
                      }
                      onReadBook={onReadBook}
                      onDownloadBook={onDownloadBook}
                    />
                  ))}
                </div>

                {/* Pagination */}
                {totalPages > 1 && (
                  <div className="mt-10 flex items-center justify-center gap-2 tabular-nums">
                    <button
                      type="button"
                      disabled={currentPage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className="px-3 py-1.5 text-xs border border-[#DDD5C4] dark:border-[#323732] rounded-sm disabled:opacity-40"
                    >
                      السابق
                    </button>
                    <span className="text-xs px-3">
                      صفحة {currentPage} من {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={currentPage >= totalPages}
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      className="px-3 py-1.5 text-xs border border-[#DDD5C4] dark:border-[#323732] rounded-sm disabled:opacity-40"
                    >
                      التالي
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div className="bg-[#FAF7F0] dark:bg-[#1E211E] border border-[#DDD5C4] dark:border-[#323732] rounded-sm p-12 text-center max-w-xl mx-auto">
                <FolderOpen className="w-10 h-10 text-[#5C5D57] mx-auto mb-3 stroke-[1.5]" />
                <h2 className="font-editorial text-2xl font-bold mb-2">
                  {books.length === 0
                    ? 'لم يتم نشر مؤلفات في المكتبة العامة بعد'
                    : 'لا توجد كتب مطابقة لبحثك'}
                </h2>
                <p className="text-sm text-[#5C5D57] dark:text-[#A6A8A0] mb-6 leading-relaxed">
                  {books.length === 0
                    ? 'سيتم نشر مؤلفات الكاتب جهاد حجاج هنا قريبًا، تابعونا.'
                    : 'جرّب البحث بكلمات أخرى أو استعراض جميع الأقسام المتاحة.'}
                </p>
                {books.length === 0 ? null : (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedCategorySlug('all');
                      setSelectedSeriesSlug('all');
                    }}
                    className="px-5 py-2.5 text-xs font-medium bg-[#193D33] text-[#F5F0E6] rounded-sm"
                  >
                    عرض جميع الكتب
                  </button>
                )}
              </div>
            )}
          </div>
          );
        })()}

        {/* ==================== 3. INDIVIDUAL BOOK PAGE (/book/:slug) ==================== */}
        {route.page === 'book_detail' && (() => {
          const listedBook = books.find((b) => b.slug === route.slug);
          const book =
            detailBook && detailBook.slug === route.slug ? detailBook : listedBook;

          // The detail API is authoritative: a 404 means the book is no longer
          // published or was deleted after the (cached) listing was produced.
          if (detailError === 'not_found') {
            return (
              <div className="max-w-3xl mx-auto px-4 py-20 text-center">
                <h1 className="font-editorial text-3xl font-bold mb-3">
                  الكتاب المطلوب غير متوفر
                </h1>
                <p className="text-sm text-[#5C5D57] dark:text-[#A6A8A0] mb-6">
                  قد يكون الرابط قد تغيّر أو أن الكتاب لم يعد منشوراً حالياً.
                </p>
                <AppLink
                  route={{ page: 'books' }}
                  onNavigate={onNavigate}
                  className="inline-block px-5 py-2.5 text-xs font-medium bg-[#193D33] text-[#F5F0E6] rounded-sm"
                >
                  العودة إلى المكتبة الرقمية
                </AppLink>
              </div>
            );
          }

          if (!book) {
            if (detailLoading) {
              return (
                <div className="max-w-3xl mx-auto px-4 py-24 flex flex-col items-center justify-center text-center">
                  <Loader2 className="w-7 h-7 animate-spin text-[#193D33] dark:text-[#C8AA72] mb-3" />
                  <p className="text-sm text-[#5C5D57] dark:text-[#A6A8A0]">
                    جاري تحميل تفاصيل الكتاب...
                  </p>
                </div>
              );
            }
            return (
              <div className="max-w-3xl mx-auto px-4 py-20 text-center">
                <h1 className="font-editorial text-3xl font-bold mb-3">
                  الكتاب المطلوب غير متوفر
                </h1>
                <p className="text-sm text-[#5C5D57] dark:text-[#A6A8A0] mb-6">
                  قد يكون الرابط قد تغيّر أو أن الكتاب غير منشور حالياً.
                </p>
                <AppLink
                  route={{ page: 'books' }}
                  onNavigate={onNavigate}
                  className="inline-block px-5 py-2.5 text-xs font-medium bg-[#193D33] text-[#F5F0E6] rounded-sm"
                >
                  العودة إلى المكتبة الرقمية
                </AppLink>
              </div>
            );
          }

          const relatedBooks = books
            .filter(
              (b) =>
                b.id !== book.id &&
                (b.categories?.some((c) =>
                  book.categories?.some((bc) => bc.id === c.id)
                ) ||
                  b.seriesLinks?.some((s) =>
                    book.seriesLinks?.some((bs) => bs.seriesId === s.seriesId)
                  ))
            )
            .slice(0, 4);

          return (
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
              {/* Breadcrumb */}
              <nav
                aria-label="مسار الصفحة"
                className="flex items-center gap-2 text-xs text-[#5C5D57] dark:text-[#A6A8A0] mb-8"
              >
                <AppLink
                  route={{ page: 'home' }}
                  onNavigate={onNavigate}
                  className="hover:underline"
                >
                  الرئيسية
                </AppLink>
                <span>/</span>
                <AppLink
                  route={{ page: 'books' }}
                  onNavigate={onNavigate}
                  className="hover:underline"
                >
                  المؤلفات
                </AppLink>
                <span>/</span>
                <span className="text-[#262724] dark:text-[#F2EFE9] font-medium truncate max-w-xs">
                  {book.title}
                </span>
              </nav>

              <div className="bg-[#FAF7F0] dark:bg-[#1E211E] border border-[#DDD5C4] dark:border-[#323732] rounded-sm p-6 sm:p-10 lg:p-12">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
                  {/* Cover Column */}
                  <div className="lg:col-span-4">
                    <div className="aspect-[3/4] max-w-sm mx-auto bg-[#193D33] border border-[#DDD5C4] dark:border-[#323732] rounded-sm overflow-hidden">
                      {book.coverUrl ? (
                        <img
                          src={assetUrl(book.coverUrl)}
                          alt={`غلاف كتاب ${book.title} — الكاتب جهاد حجاج`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full p-6 flex flex-col justify-between text-[#F5F0E6]">
                          <div className="border border-[#B2945D]/40 h-full p-5 flex flex-col justify-between">
                            <span className="text-xs text-[#D4BE94] whitespace-nowrap">
                              الكاتب جهاد{'\u00A0'}حجاج
                            </span>
                            <div className="my-auto">
                              <h2 className="font-editorial text-2xl font-bold leading-snug">
                                {book.title}
                              </h2>
                              {book.subtitle && (
                                <p className="text-xs text-[#D4BE94] mt-2">
                                  {book.subtitle}
                                </p>
                              )}
                            </div>
                            <span className="text-xs text-[#D4BE94]/80 pt-3 border-t border-[#B2945D]/30">
                              الطبعة الرقمية الرسمية
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Details & Metadata Column */}
                  <div className="lg:col-span-8 flex flex-col justify-between">
                    <div>
                      {/* Author Attribution */}
                      <div className="text-xs sm:text-sm font-medium text-[#193D33] dark:text-[#C8AA72] mb-2">
                        تأليف: الكاتب{' '}
                        <span className="whitespace-nowrap">
                          جهاد{'\u00A0'}حجاج
                        </span>
                      </div>

                      <h1 className="font-editorial text-3xl sm:text-4xl lg:text-5xl font-bold text-[#262724] dark:text-[#F2EFE9] leading-tight">
                        {formatBookHeading(book.title)}
                      </h1>

                      {book.subtitle && (
                        <p className="text-base sm:text-lg text-[#5C5D57] dark:text-[#A6A8A0] mt-2">
                          {book.subtitle}
                        </p>
                      )}

                      {/* Categories & Series Unboxed Inline Metadata */}
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C5D57] dark:text-[#A6A8A0] mt-4 pb-6 border-b border-[#DDD5C4] dark:border-[#323732]">
                        {book.categories && book.categories.length > 0 && (
                          <span>
                            الأقسام:{' '}
                            {book.categories.map((c, idx) => (
                              <React.Fragment key={c.id}>
                                {idx > 0 && ' ، '}
                                <AppLink
                                  route={{ page: 'books', categorySlug: c.slug }}
                                  onNavigate={onNavigate}
                                  className="text-[#193D33] dark:text-[#C8AA72] hover:underline font-medium"
                                >
                                  {c.name}
                                </AppLink>
                              </React.Fragment>
                            ))}
                          </span>
                        )}

                        {book.seriesLinks && book.seriesLinks.length > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              ضمن سلسلة:{' '}
                              {book.seriesLinks.map((s, idx) => (
                                <React.Fragment key={s.seriesId}>
                                  {idx > 0 && ' ، '}
                                  <AppLink
                                    route={{
                                      page: 'series_detail',
                                      slug: s.seriesSlug || '',
                                    }}
                                    onNavigate={onNavigate}
                                    className="text-[#193D33] dark:text-[#C8AA72] hover:underline font-medium"
                                  >
                                    {s.seriesTitle} (الجزء {s.volumeNumber})
                                  </AppLink>
                                </React.Fragment>
                              ))}
                            </span>
                          </>
                        )}
                      </div>

                      {/* Primary Reading & Download Actions */}
                      <div className="my-6 flex flex-wrap items-center gap-3">
                        {book.allowReading && book.pdfFileId ? (
                          <button
                            type="button"
                            onClick={() => onReadBook(book)}
                            className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold bg-[#193D33] text-[#F5F0E6] hover:bg-[#122D25] rounded-sm transition-colors whitespace-nowrap shrink-0"
                          >
                            <BookOpen className="w-4 h-4" />
                            <span>قراءة الكتاب مباشرة</span>
                          </button>
                        ) : (
                          <span className="text-xs text-[#5C5D57] dark:text-[#A6A8A0] py-2">
                            {book.pdfFileId
                              ? 'القراءة الإلكترونية المباشرة غير مفعّلة لهذا الكتاب.'
                              : 'صفحة تعريفية بالكتاب (النسخة الورقية / قريباً رقمياً).'}
                          </span>
                        )}

                        {book.allowDownload && book.pdfFileId && (
                          <button
                            type="button"
                            onClick={() => onDownloadBook(book)}
                            className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium border border-[#193D33] dark:border-[#C8AA72] text-[#193D33] dark:text-[#C8AA72] hover:bg-[#EFE9DC] dark:hover:bg-[#252925] rounded-sm transition-colors whitespace-nowrap shrink-0"
                          >
                            <Download className="w-4 h-4" />
                            <span>تحميل النسخة الرقمية (PDF)</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleCopyBookLink(book.slug)}
                          className="inline-flex items-center gap-1.5 px-4 py-3 text-xs font-medium border border-[#DDD5C4] dark:border-[#323732] hover:border-[#B2945D] rounded-sm transition-colors whitespace-nowrap shrink-0"
                        >
                          {copiedSlug === book.slug ? (
                            <>
                              <Check className="w-4 h-4 text-emerald-700" />
                              <span>تم نسخ الرابط</span>
                            </>
                          ) : (
                            <>
                              <Share2 className="w-4 h-4" />
                              <span>مشاركة الرابط</span>
                            </>
                          )}
                        </button>
                      </div>

                      {/* Descriptions */}
                      {book.shortDescription && (
                        <p className="text-base font-medium text-[#262724] dark:text-[#F2EFE9] leading-relaxed mb-4">
                          {book.shortDescription}
                        </p>
                      )}

                      {book.fullDescription ? (
                        <div className="prose prose-stone max-w-2xl text-sm sm:text-base text-[#5C5D57] dark:text-[#A6A8A0] leading-loose whitespace-pre-line">
                          {book.fullDescription}
                        </div>
                      ) : detailLoading ? (
                        <div className="flex items-center gap-2 text-xs text-[#5C5D57] dark:text-[#A6A8A0]">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>جاري تحميل الوصف الكامل...</span>
                        </div>
                      ) : (
                        <div className="rounded-sm border border-[#DDD5C4] dark:border-[#323732] px-4 py-3 text-xs text-[#5C5D57] dark:text-[#A6A8A0] flex flex-wrap items-center gap-3">
                          <span>{detailError || 'لم يتم إدراج وصف تفصيلي لهذا الكتاب.'}</span>
                          {detailError && (
                            <button
                              type="button"
                              onClick={() =>
                                onNavigate({ page: 'book_detail', slug: route.slug })
                              }
                              className="font-semibold text-[#193D33] dark:text-[#C8AA72] hover:underline"
                            >
                              إعادة المحاولة
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Verified Publishing Metadata Grid (Only shows metadata that actually exists!) */}
                    {(book.publicationYear ||
                      book.publisher ||
                      book.pageCount ||
                      book.isbn) && (
                      <dl className="mt-8 pt-6 border-t border-[#DDD5C4] dark:border-[#323732] grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs tabular-nums">
                        {book.publicationYear && (
                          <div>
                            <dt className="text-[#5C5D57] dark:text-[#A6A8A0] mb-1">
                              سنة النشر
                            </dt>
                            <dd className="font-semibold text-sm">{book.publicationYear}</dd>
                          </div>
                        )}
                        {book.publisher && (
                          <div>
                            <dt className="text-[#5C5D57] dark:text-[#A6A8A0] mb-1">
                              دار النشر
                            </dt>
                            <dd className="font-semibold text-sm">{book.publisher}</dd>
                          </div>
                        )}
                        {book.pageCount && (
                          <div>
                            <dt className="text-[#5C5D57] dark:text-[#A6A8A0] mb-1">
                              عدد الصفحات
                            </dt>
                            <dd className="font-semibold text-sm">{book.pageCount} صفحة</dd>
                          </div>
                        )}
                        {book.isbn && (
                          <div>
                            <dt className="text-[#5C5D57] dark:text-[#A6A8A0] mb-1">
                              الترقيم الدولي (ISBN)
                            </dt>
                            <dd className="font-semibold text-sm font-mono">{book.isbn}</dd>
                          </div>
                        )}
                      </dl>
                    )}
                  </div>
                </div>
              </div>

              {/* Related Books */}
              {relatedBooks.length > 0 && (
                <section className="mt-14">
                  <h2 className="font-editorial text-2xl sm:text-3xl font-bold mb-6">
                    مؤلفات ذات صلة
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                    {relatedBooks.map((rb) => (
                      <BookCard
                        key={rb.id}
                        book={rb}
                        onSelectBook={(slug) =>
                          onNavigate({ page: 'book_detail', slug })
                        }
                        onReadBook={onReadBook}
                        onDownloadBook={onDownloadBook}
                      />
                    ))}
                  </div>
                </section>
              )}
            </div>
          );
        })()}

        {/* ==================== 4. SERIES LIST & SERIES DETAIL ==================== */}
        {route.page === 'bibliography' && (() => {
          const sorted = [...BIBLIOGRAPHY_ENTRIES].sort((x, y) => {
            const xy = Number(x.year || 9999);
            const yy = Number(y.year || 9999);
            return xy - yy || x.title.localeCompare(y.title, 'ar');
          });
          return (
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
              <div className="mb-8 pb-6 border-b border-[#DDD5C4] dark:border-[#323732]">
                <p className="text-xs text-[#193D33] dark:text-[#C8AA72] font-medium mb-1">
                  قائمة موثّقة بالمصادر
                </p>
                <h1 className="font-editorial text-3xl sm:text-4xl font-bold">
                  فهرس مؤلفات الكاتب{' '}
                  <span className="whitespace-nowrap">جهاد{'\u00A0'}حجاج</span>
                </h1>
                <p className="text-sm text-[#5C5D57] dark:text-[#A6A8A0] leading-relaxed mt-4 max-w-3xl">
                  {BIBLIOGRAPHY_INTRO}
                </p>
              </div>

              <h2 className="font-editorial text-2xl font-bold mb-4">
                قائمة المؤلفات الموثّقة ({sorted.length} عنوانًا)
              </h2>
              <div className="overflow-x-auto border border-[#DDD5C4] dark:border-[#323732] rounded-sm">
                <table className="w-full text-sm text-right border-collapse">
                  <thead className="bg-[#EFE9DC] dark:bg-[#252925]">
                    <tr>
                      <th scope="col" className="p-3 font-semibold whitespace-nowrap">العنوان</th>
                      <th scope="col" className="p-3 font-semibold whitespace-nowrap">الناشر</th>
                      <th scope="col" className="p-3 font-semibold whitespace-nowrap">السنة</th>
                      <th scope="col" className="p-3 font-semibold whitespace-nowrap">الصفحات</th>
                      <th scope="col" className="p-3 font-semibold whitespace-nowrap">المصدر</th>
                      <th scope="col" className="p-3 font-semibold whitespace-nowrap">الإتاحة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sorted.map((entry) => (
                      <tr
                        key={`${entry.title}-${entry.year || ''}`}
                        className="border-t border-[#DDD5C4] dark:border-[#323732] align-top"
                      >
                        <td className="p-3 min-w-[220px]">
                          <span className="font-medium text-[#262724] dark:text-[#F2EFE9]">
                            {entry.slug ? (
                              <AppLink
                                route={{ page: 'book_detail', slug: entry.slug }}
                                onNavigate={onNavigate}
                                className="hover:underline"
                              >
                                {entry.title}
                              </AppLink>
                            ) : (
                              entry.title
                            )}
                          </span>
                          {entry.note && (
                            <p className="text-xs text-[#5C5D57] dark:text-[#A6A8A0] mt-1 leading-relaxed">
                              {entry.note}
                            </p>
                          )}
                        </td>
                        <td className="p-3 text-[#5C5D57] dark:text-[#A6A8A0]">{entry.publisher || '—'}</td>
                        <td className="p-3 text-[#5C5D57] dark:text-[#A6A8A0] tabular-nums">{entry.year || '—'}</td>
                        <td className="p-3 text-[#5C5D57] dark:text-[#A6A8A0] tabular-nums">{entry.pages || '—'}</td>
                        <td className="p-3 text-xs text-[#5C5D57] dark:text-[#A6A8A0]">
                          {entry.sources.map((source, idx) => (
                            <React.Fragment key={source.url}>
                              {idx > 0 && '، '}
                              <a
                                href={source.url}
                                target="_blank"
                                rel="nofollow noopener noreferrer"
                                className="text-[#193D33] dark:text-[#C8AA72] hover:underline"
                              >
                                {source.label}
                              </a>
                            </React.Fragment>
                          ))}
                        </td>
                        <td className="p-3 text-xs whitespace-nowrap">
                          {entry.slug ? (
                            <AppLink
                              route={{ page: 'books' }}
                              onNavigate={onNavigate}
                              className="text-[#193D33] dark:text-[#C8AA72] font-medium hover:underline"
                            >
                              متاح للقراءة والتحميل
                            </AppLink>
                          ) : (
                            <span className="text-[#5C5D57] dark:text-[#A6A8A0]">غير منشور رقميًا بعد</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <section className="mt-10 max-w-3xl">
                <h2 className="font-editorial text-2xl font-bold mb-3">المنهجية والمصادر</h2>
                <p className="text-sm text-[#5C5D57] dark:text-[#A6A8A0] leading-relaxed">
                  {BIBLIOGRAPHY_METHOD}
                </p>
                <p className="text-sm text-[#5C5D57] dark:text-[#A6A8A0] leading-relaxed mt-4">
                  الكتب التي اكتملت رقمنتها متاحة في{' '}
                  <AppLink
                    route={{ page: 'books' }}
                    onNavigate={onNavigate}
                    className="text-[#193D33] dark:text-[#C8AA72] font-medium hover:underline"
                  >
                    المكتبة الرقمية
                  </AppLink>{' '}
                  للقراءة أونلاين والتحميل PDF مجانًا. وللتعرف على الكاتب وسيرته، اقرأ{' '}
                  <AppLink
                    route={{ page: 'about' }}
                    onNavigate={onNavigate}
                    className="text-[#193D33] dark:text-[#C8AA72] font-medium hover:underline"
                  >
                    سيرة الكاتب جهاد محمد حجاج
                  </AppLink>
                  .
                </p>
              </section>
            </div>
          );
        })()}

        {route.page === 'series_list' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
            <div className="mb-8 pb-6 border-b border-[#DDD5C4] dark:border-[#323732]">
              <p className="text-xs text-[#193D33] dark:text-[#C8AA72] font-medium mb-1">
                المجموعات والموسوعات
              </p>
              <h1 className="font-editorial text-3xl sm:text-4xl font-bold">
                سلاسل مؤلفات الكاتب{' '}
                <span className="whitespace-nowrap">جهاد{'\u00A0'}حجاج</span>
              </h1>
            </div>

            {series.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {series.map((s) => (
                  <div
                    key={s.id}
                    className="bg-[#FAF7F0] dark:bg-[#1E211E] border border-[#DDD5C4] dark:border-[#323732] p-6 sm:p-8 rounded-sm flex flex-col justify-between"
                  >
                    <div>
                      <div className="text-xs text-[#5C5D57] dark:text-[#A6A8A0] mb-1 tabular-nums">
                        سلسلة كاملة · {s.bookCount || 0} أجزاء منشورة
                      </div>
                      <h2 className="font-editorial text-2xl sm:text-3xl font-bold mb-3">
                        {s.title}
                      </h2>
                      {s.description && (
                        <p className="text-sm text-[#5C5D57] dark:text-[#A6A8A0] leading-relaxed mb-6">
                          {s.description}
                        </p>
                      )}
                    </div>
                    <div className="pt-4 border-t border-[#DDD5C4] dark:border-[#323732] flex justify-end">
                      <AppLink
                        route={{ page: 'series_detail', slug: s.slug }}
                        onNavigate={onNavigate}
                        className="px-4 py-2 text-xs font-medium bg-[#193D33] text-[#F5F0E6] rounded-sm"
                      >
                        استعراض أجزاء السلسلة بالترتيب
                      </AppLink>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-[#FAF7F0] dark:bg-[#1E211E] border border-[#DDD5C4] dark:border-[#323732] p-12 rounded-sm text-center max-w-xl mx-auto">
                <Layers className="w-10 h-10 text-[#5C5D57] mx-auto mb-3 stroke-[1.5]" />
                <h2 className="font-editorial text-2xl font-bold mb-2">
                  لم تتم إضافة سلاسل كتب بعد
                </h2>
                <p className="text-sm text-[#5C5D57] dark:text-[#A6A8A0] mb-6">
                  ستظهر سلاسل مؤلفات الكاتب هنا فور نشرها.
                </p>
              </div>
            )}
          </div>
        )}

        {route.page === 'series_detail' && (() => {
          const currentSeries = series.find((s) => s.slug === route.slug);
          if (!currentSeries) {
            return (
              <div className="max-w-3xl mx-auto px-4 py-20 text-center">
                <h1 className="font-editorial text-3xl font-bold mb-4">
                  السلسلة المطلوبة غير موجودة
                </h1>
                <AppLink
                  route={{ page: 'series_list' }}
                  onNavigate={onNavigate}
                  className="inline-block px-5 py-2.5 text-xs font-medium bg-[#193D33] text-[#F5F0E6] rounded-sm"
                >
                  جميع السلاسل
                </AppLink>
              </div>
            );
          }

          return (
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
              <div className="mb-8 pb-6 border-b border-[#DDD5C4] dark:border-[#323732]">
                <AppLink
                  route={{ page: 'series_list' }}
                  onNavigate={onNavigate}
                  className="text-xs text-[#193D33] dark:text-[#C8AA72] hover:underline mb-2 inline-block"
                >
                  ← العودة إلى جميع السلاسل
                </AppLink>
                <h1 className="font-editorial text-3xl sm:text-4xl font-bold">
                  {currentSeries.title}
                </h1>
                {currentSeries.description && (
                  <p className="text-sm sm:text-base text-[#5C5D57] dark:text-[#A6A8A0] mt-2 max-w-3xl leading-relaxed">
                    {currentSeries.description}
                  </p>
                )}
              </div>

              {currentSeries.volumes && currentSeries.volumes.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                  {currentSeries.volumes.map((vol: BookItem) => (
                    <div key={vol.id} className="flex flex-col">
                      <div className="text-xs font-semibold text-[#193D33] dark:text-[#C8AA72] mb-2 tabular-nums">
                        الجزء / المجلد {vol.volumeNumber}
                      </div>
                      <BookCard
                        book={vol}
                        onSelectBook={(slug) =>
                          onNavigate({ page: 'book_detail', slug })
                        }
                        onReadBook={onReadBook}
                        onDownloadBook={onDownloadBook}
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-[#5C5D57]">
                  لم يتم ربط كتب منشورة بهذه السلسلة حتى الآن.
                </p>
              )}
            </div>
          );
        })()}

        {/* ==================== 5. AUTHOR BIOGRAPHY PAGE (/about) ==================== */}
        {route.page === 'about' && (
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
            <div className="bg-[#FAF7F0] dark:bg-[#1E211E] border border-[#DDD5C4] dark:border-[#323732] rounded-sm p-8 sm:p-12">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start pb-10 border-b border-[#DDD5C4] dark:border-[#323732]">
                <div className="md:col-span-8">
                  <p className="text-xs text-[#193D33] dark:text-[#C8AA72] font-medium mb-2">
                    السيرة الذاتية والمسيرة الأدبية والصحفية
                  </p>
                  <h1 className="font-editorial text-4xl sm:text-5xl font-bold mb-4">
                    سيرة الكاتب{' '}
                    <span className="whitespace-nowrap">جهاد{'\u00A0'}محمد{'\u00A0'}حجاج</span>
                  </h1>
                  <p className="text-base sm:text-lg text-[#262724] dark:text-[#F2EFE9] leading-relaxed">
                    {authorProfile.shortBio}
                  </p>
                </div>

                <div className="md:col-span-4">
                  <div className="aspect-[3/4] bg-[#193D33] border border-[#B2945D]/40 rounded-sm overflow-hidden flex items-center justify-center p-6 text-center text-[#F5F0E6]">
                    {portraitSource ? (
                      <img
                        src={assetUrl(portraitSource)}
                        alt="الكاتب جهاد حجاج"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div>
                        <User className="w-12 h-12 text-[#D4BE94] mx-auto mb-3 stroke-[1.25]" />
                        <p className="font-editorial text-2xl font-bold whitespace-nowrap">
                          الكاتب جهاد{'\u00A0'}حجاج
                        </p>
                        <p className="text-xs text-[#D4BE94] mt-1">
                          {settings.authorTitle}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Full Biography Text */}
              <div className="py-8 space-y-6">
                <h2 className="font-editorial text-2xl sm:text-3xl font-bold">
                  المسيرة والسيرة التفصيلية
                </h2>
                <div className="text-base text-[#262724] dark:text-[#F2EFE9] leading-loose whitespace-pre-line max-w-3xl">
                  {authorProfile.fullBio}
                </div>
              </div>

              {/* Literary & Journalistic Background */}
              {(authorProfile.literaryBackground ||
                authorProfile.journalisticBackground) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 py-8 border-t border-[#DDD5C4] dark:border-[#323732]">
                  {authorProfile.literaryBackground && (
                    <div>
                      <h3 className="font-editorial text-2xl font-bold mb-2">
                        الإسهام الأدبي والتأليفي
                      </h3>
                      <p className="text-sm text-[#5C5D57] dark:text-[#A6A8A0] leading-relaxed whitespace-pre-line">
                        {authorProfile.literaryBackground}
                      </p>
                    </div>
                  )}
                  {authorProfile.journalisticBackground && (
                    <div>
                      <h3 className="font-editorial text-2xl font-bold mb-2">
                        المسيرة الصحفية
                      </h3>
                      <p className="text-sm text-[#5C5D57] dark:text-[#A6A8A0] leading-relaxed whitespace-pre-line">
                        {authorProfile.journalisticBackground}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Career Milestones */}
              {milestones.length > 0 && (
                <div className="py-8 border-t border-[#DDD5C4] dark:border-[#323732]">
                  <h3 className="font-editorial text-2xl font-bold mb-6">
                    محطات بارزة في المسيرة
                  </h3>
                  <div className="space-y-4">
                    {milestones.map((m, i) => (
                      <div
                        key={i}
                        className="p-4 bg-[#F5F0E6] dark:bg-[#161816] border border-[#DDD5C4] dark:border-[#323732] rounded-sm"
                      >
                        <div className="text-xs font-semibold text-[#193D33] dark:text-[#C8AA72] tabular-nums">
                          {m.year}
                        </div>
                        <div className="font-editorial text-xl font-bold mt-0.5">
                          {m.title}
                        </div>
                        {m.description && (
                          <p className="text-sm text-[#5C5D57] dark:text-[#A6A8A0] mt-1">
                            {m.description}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Achievements */}
              {achievements.length > 0 && (
                <div className="py-8 border-t border-[#DDD5C4] dark:border-[#323732]">
                  <h3 className="font-editorial text-2xl font-bold mb-4">
                    إنجازات وإصدارات مميزة
                  </h3>
                  <ul className="space-y-2 text-sm text-[#262724] dark:text-[#F2EFE9] list-disc list-inside">
                    {achievements.map((ach, i) => (
                      <li key={i}>{ach}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* FAQ Link */}
              <div className="pt-8 border-t border-[#DDD5C4] dark:border-[#323732] flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="font-editorial text-xl font-bold mb-1">
                    الأسئلة الشائعة عن الكاتب جهاد{'\u00A0'}حجاج
                  </h3>
                  <p className="text-xs sm:text-sm text-[#5C5D57] dark:text-[#A6A8A0]">
                    إجابات موجزة وموثّقة حول نشأة الكاتب وعضوياته ومجالات مؤلفاته وطريقة القراءة والتحميل.
                  </p>
                </div>
                <AppLink
                  route={{ page: 'faq' }}
                  onNavigate={onNavigate}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-medium bg-[#193D33] text-[#F5F0E6] hover:bg-[#122D25] rounded-sm transition-colors whitespace-nowrap shrink-0"
                >
                  <span>أسئلة شائعة</span>
                  <ArrowLeft className="w-4 h-4" />
                </AppLink>
              </div>
            </div>
          </div>
        )}

        {/* ==================== 5B. FAQ PAGE (/faq) ==================== */}
        {route.page === 'faq' && (
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
            <nav
              aria-label="مسار الصفحة"
              className="flex items-center gap-2 text-xs text-[#5C5D57] dark:text-[#A6A8A0] mb-6"
            >
              <AppLink
                route={{ page: 'home' }}
                onNavigate={onNavigate}
                className="hover:underline"
              >
                الرئيسية
              </AppLink>
              <span>/</span>
              <span className="text-[#262724] dark:text-[#F2EFE9] font-medium">
                الأسئلة الشائعة
              </span>
            </nav>

            <div className="bg-[#FAF7F0] dark:bg-[#1E211E] border border-[#DDD5C4] dark:border-[#323732] rounded-sm p-8 sm:p-12">
              <div className="pb-8 border-b border-[#DDD5C4] dark:border-[#323732]">
                <p className="text-xs text-[#193D33] dark:text-[#C8AA72] font-medium mb-2">
                  معلومات موثقة من السيرة الرسمية والمكتبة الرقمية
                </p>
                <h1 className="font-editorial text-3xl sm:text-4xl lg:text-5xl font-bold mb-4">
                  الأسئلة الشائعة عن الكاتب جهاد{'\u00A0'}حجاج
                </h1>
                <p className="text-sm sm:text-base text-[#5C5D57] dark:text-[#A6A8A0] leading-relaxed max-w-3xl">
                  إجابات مباشرة وموثّقة حول سيرة الكاتب الصحفي والمفكر الإسلامي المصري جهاد محمد حجاج، ومسيرته الأدبية والصحفية، وعضوياته، ومجالات مؤلفاته، وكيفية قراءة وتحميل كتبه من الموقع الرسمي.
                </p>
              </div>

              <div className="py-8 space-y-4">
                {faqItems.map((item) => (
                  <details
                    key={item.number}
                    open
                    className="group bg-[#F5F0E6] dark:bg-[#161816] border border-[#DDD5C4] dark:border-[#323732] rounded-sm p-5 sm:p-6"
                  >
                    <summary className="list-none cursor-pointer flex items-start justify-between gap-4 font-editorial text-xl sm:text-2xl font-bold text-[#262724] dark:text-[#F2EFE9]">
                      <span className="leading-snug">
                        <span className="text-[#193D33] dark:text-[#C8AA72] ml-2">
                          {item.number}.
                        </span>
                        {item.question}
                      </span>
                      <ChevronDown className="w-5 h-5 text-[#193D33] dark:text-[#C8AA72] shrink-0 mt-1 transition-transform group-open:rotate-180" />
                    </summary>
                    <div className="mt-4 pt-4 border-t border-[#DDD5C4]/70 dark:border-[#323732] text-sm sm:text-base text-[#262724] dark:text-[#F2EFE9] leading-loose space-y-3">
                      <p>{item.answer}</p>
                      {item.bullets && item.bullets.length > 0 && (
                        <ul className="space-y-1.5 list-disc list-inside text-[#262724] dark:text-[#F2EFE9]">
                          {item.bullets.map((b, idx) => (
                            <li key={idx}>{b}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </details>
                ))}
              </div>

              <div className="pt-8 border-t border-[#DDD5C4] dark:border-[#323732] flex flex-wrap items-center justify-between gap-4">
                <p className="text-xs sm:text-sm text-[#5C5D57] dark:text-[#A6A8A0]">
                  للمزيد من التفاصيل يمكنكم تصفح السيرة الذاتية الكاملة أو استكشاف المكتبة الرقمية.
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <AppLink
                    route={{ page: 'about' }}
                    onNavigate={onNavigate}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-medium bg-[#193D33] text-[#F5F0E6] hover:bg-[#122D25] rounded-sm transition-colors"
                  >
                    <span>السيرة الذاتية للكاتب</span>
                    <ArrowLeft className="w-4 h-4" />
                  </AppLink>
                  <AppLink
                    route={{ page: 'books' }}
                    onNavigate={onNavigate}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-medium border border-[#DDD5C4] dark:border-[#323732] text-[#262724] dark:text-[#F2EFE9] hover:border-[#193D33] dark:hover:border-[#C8AA72] rounded-sm transition-colors"
                  >
                    <span>تصفح المكتبة الرقمية</span>
                  </AppLink>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== 6. JOURNALISTIC ARCHIVE (/archive) ==================== */}
        {route.page === 'archive' && (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
            {!settings.archivePublicEnabled ? (
              <div className="bg-[#FAF7F0] dark:bg-[#1E211E] border border-[#DDD5C4] dark:border-[#323732] p-12 rounded-sm text-center max-w-xl mx-auto">
                <h1 className="font-editorial text-3xl font-bold mb-3">
                  الأرشيف الصحفي غير مفعّل للجمهور حالياً
                </h1>
                <p className="text-sm text-[#5C5D57] dark:text-[#A6A8A0] mb-6">
                  هذا القسم مخصص للأرشيف الصحفي والمقالات التاريخية، وسيتاح للجمهور قريبًا.
                </p>
                <AppLink
                  route={{ page: 'home' }}
                  onNavigate={onNavigate}
                  className="inline-block px-5 py-2.5 text-xs font-medium bg-[#193D33] text-[#F5F0E6] rounded-sm"
                >
                  العودة إلى الصفحة الرئيسية
                </AppLink>
              </div>
            ) : (
              <div>
                <div className="mb-8 pb-6 border-b border-[#DDD5C4] dark:border-[#323732]">
                  <p className="text-xs text-[#193D33] dark:text-[#C8AA72] font-medium mb-1">
                    الأرشيف الصحفي والمقالات
                  </p>
                  <h1 className="font-editorial text-3xl sm:text-4xl font-bold">
                    مقالات وأرشيف الكاتب{' '}
                    <span className="whitespace-nowrap">جهاد{'\u00A0'}حجاج</span>
                  </h1>
                </div>

                {articles.length > 0 ? (
                  <div className="space-y-6">
                    {articles.map((art) => (
                      <article
                        key={art.id}
                        className="bg-[#FAF7F0] dark:bg-[#1E211E] border border-[#DDD5C4] dark:border-[#323732] p-6 sm:p-8 rounded-sm"
                      >
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C5D57] dark:text-[#A6A8A0] mb-2 tabular-nums">
                          {art.publicationName && <span>{art.publicationName}</span>}
                          {art.publicationDate && (
                            <>
                              <span>·</span>
                              <span>{art.publicationDate}</span>
                            </>
                          )}
                        </div>
                        <h2 className="font-editorial text-2xl font-bold mb-3">
                          {art.title}
                        </h2>
                        {art.body && (
                          <p className="text-sm sm:text-base text-[#262724] dark:text-[#F2EFE9] leading-relaxed whitespace-pre-line mb-4">
                            {art.body}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-4 pt-3 border-t border-[#DDD5C4]/60 dark:border-[#323732] text-xs">
                          {art.scannedImageUrl && (
                            <a
                              href={assetUrl(art.scannedImageUrl)}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[#193D33] dark:text-[#C8AA72] hover:underline"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              <span>عرض صورة القصاصة الصحفية</span>
                            </a>
                          )}
                          {art.externalSourceUrl && (
                            <a
                              href={art.externalSourceUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[#193D33] dark:text-[#C8AA72] hover:underline"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>المصدر الأصلي</span>
                            </a>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-[#5C5D57]">
                    لا توجد مقالات منشورة في الأرشيف العام حالياً.
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* ==================== 7. CONTACT PAGE (/contact) ==================== */}
        {route.page === 'contact' && (
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
            <div className="mb-8 pb-6 border-b border-[#DDD5C4] dark:border-[#323732]">
              <p className="text-xs text-[#193D33] dark:text-[#C8AA72] font-medium mb-1">
                المراسلات والتواصل الرسمي
              </p>
              <h1 className="font-editorial text-3xl sm:text-4xl font-bold">
                تواصل مع مكتب الكاتب{' '}
                <span className="whitespace-nowrap">جهاد{'\u00A0'}حجاج</span>
              </h1>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
              <div className="md:col-span-5 bg-[#FAF7F0] dark:bg-[#1E211E] border border-[#DDD5C4] dark:border-[#323732] p-6 sm:p-8 rounded-sm space-y-6">
                <h2 className="font-editorial text-2xl font-bold">
                  بيانات التواصل
                </h2>
                <p className="text-sm text-[#5C5D57] dark:text-[#A6A8A0] leading-relaxed">
                  نرحب بتواصلكم واستفساراتكم حول مؤلفات وإصدارات الكاتب جهاد{'\u00A0'}حجاج وطلبات النشر والتوزيع.
                </p>

                <div className="space-y-4 text-sm">
                  {settings.contactEmail && (
                    <div className="flex items-center gap-3">
                      <Mail className="w-4 h-4 text-[#193D33] dark:text-[#C8AA72] shrink-0" />
                      <a
                        href={`mailto:${settings.contactEmail}`}
                        className="hover:underline"
                      >
                        {settings.contactEmail}
                      </a>
                    </div>
                  )}
                  {settings.contactPhone && (
                    <div className="flex items-center gap-3">
                      <Phone className="w-4 h-4 text-[#193D33] dark:text-[#C8AA72] shrink-0" />
                      <a
                        href={`tel:${settings.contactPhone}`}
                        dir="ltr"
                        className="tabular-nums hover:underline"
                      >
                        {settings.contactPhone}
                      </a>
                    </div>
                  )}
                  {socialLinks.whatsapp && (
                    <div className="pt-2">
                      <a
                        href={socialLinks.whatsapp}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold bg-[#193D33] text-[#F5F0E6] hover:bg-[#122D25] rounded-sm transition-colors whitespace-nowrap"
                      >
                        <MessageCircle className="w-4 h-4 text-[#D4BE94] shrink-0" />
                        <span>تواصل مباشر عبر واتساب</span>
                      </a>
                    </div>
                  )}
                  {settings.contactLocation && (
                    <div className="flex items-center gap-3">
                      <MapPin className="w-4 h-4 text-[#193D33] dark:text-[#C8AA72] shrink-0" />
                      <span>{settings.contactLocation}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="md:col-span-7 bg-[#FAF7F0] dark:bg-[#1E211E] border border-[#DDD5C4] dark:border-[#323732] p-6 sm:p-8 rounded-sm">
                <h2 className="font-editorial text-2xl font-bold mb-4">
                  نموذج المراسلة المباشرة
                </h2>
                {contactSubmitted ? (
                  <div className="p-6 bg-emerald-950/10 border border-emerald-700/30 rounded-sm text-center">
                    <Check className="w-8 h-8 text-emerald-700 mx-auto mb-2" />
                    <h3 className="font-editorial text-xl font-bold mb-1">
                      تم استلام رسالتك بنجاح
                    </h3>
                    <p className="text-xs text-[#5C5D57] dark:text-[#A6A8A0] mb-4">
                      شكراً لتواصلك مع الموقع الرسمي للكاتب جهاد{'\u00A0'}حجاج.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setContactSubmitted(false);
                        setContactForm({ name: '', email: '', subject: '', message: '' });
                      }}
                      className="px-4 py-2 text-xs font-medium bg-[#193D33] text-[#F5F0E6] rounded-sm"
                    >
                      إرسال رسالة أخرى
                    </button>
                  </div>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      setContactSubmitted(true);
                    }}
                    className="space-y-4"
                  >
                    <div>
                      <label className="block text-xs font-medium mb-1">
                        الاسم الكريم *
                      </label>
                      <input
                        type="text"
                        required
                        value={contactForm.name}
                        onChange={(e) =>
                          setContactForm({ ...contactForm, name: e.target.value })
                        }
                        className="w-full px-3 py-2 text-sm bg-[#F5F0E6] dark:bg-[#161816] border border-[#DDD5C4] dark:border-[#323732] rounded-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">
                        البريد الإلكتروني *
                      </label>
                      <input
                        type="email"
                        required
                        value={contactForm.email}
                        onChange={(e) =>
                          setContactForm({ ...contactForm, email: e.target.value })
                        }
                        className="w-full px-3 py-2 text-sm bg-[#F5F0E6] dark:bg-[#161816] border border-[#DDD5C4] dark:border-[#323732] rounded-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">
                        الموضوع *
                      </label>
                      <input
                        type="text"
                        required
                        value={contactForm.subject}
                        onChange={(e) =>
                          setContactForm({ ...contactForm, subject: e.target.value })
                        }
                        className="w-full px-3 py-2 text-sm bg-[#F5F0E6] dark:bg-[#161816] border border-[#DDD5C4] dark:border-[#323732] rounded-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">
                        نص الرسالة *
                      </label>
                      <textarea
                        rows={4}
                        required
                        value={contactForm.message}
                        onChange={(e) =>
                          setContactForm({ ...contactForm, message: e.target.value })
                        }
                        className="w-full px-3 py-2 text-sm bg-[#F5F0E6] dark:bg-[#161816] border border-[#DDD5C4] dark:border-[#323732] rounded-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      className="px-6 py-2.5 text-xs sm:text-sm font-semibold bg-[#193D33] text-[#F5F0E6] hover:bg-[#122D25] rounded-sm transition-colors"
                    >
                      إرسال الرسالة
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ==================== 8. NOT FOUND (404) ==================== */}
        {route.page === 'not_found' && (
          <div className="max-w-3xl mx-auto px-4 py-20 text-center">
            <p className="text-xs text-[#193D33] dark:text-[#C8AA72] font-medium mb-2 tabular-nums">
              404
            </p>
            <h1 className="font-editorial text-3xl sm:text-4xl font-bold mb-3">
              الصفحة غير موجودة
            </h1>
            <p className="text-sm text-[#5C5D57] dark:text-[#A6A8A0] mb-6 leading-relaxed">
              عذراً، الرابط الذي تبحث عنه غير موجود أو تم نقله. يمكنك العودة إلى الصفحة الرئيسية أو تصفح المكتبة الرقمية.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <AppLink
                route={{ page: 'home' }}
                onNavigate={onNavigate}
                className="px-5 py-2.5 text-xs font-medium bg-[#193D33] text-[#F5F0E6] hover:bg-[#122D25] rounded-sm transition-colors"
              >
                العودة إلى الصفحة الرئيسية
              </AppLink>
              <AppLink
                route={{ page: 'books' }}
                onNavigate={onNavigate}
                className="px-5 py-2.5 text-xs font-medium border border-[#DDD5C4] dark:border-[#323732] text-[#262724] dark:text-[#F2EFE9] hover:border-[#193D33] rounded-sm transition-colors"
              >
                تصفح المكتبة الرقمية
              </AppLink>
            </div>
          </div>
        )}
      </main>

      {/* Editorial Footer */}
      <footer className="bg-[#193D33] text-[#F5F0E6] border-t border-[#B2945D]/30 mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          {/* Mailing List Subscription Section */}
          <div className="bg-[#122D25] border border-[#B2945D]/35 rounded-sm p-6 sm:p-8 mb-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-5 space-y-2">
                <div className="inline-flex items-center gap-2 text-xs font-medium text-[#D4BE94]">
                  <Mail className="w-4 h-4 shrink-0" />
                  <span>القائمة البريدية الرسمية</span>
                </div>
                <h2 className="font-editorial text-2xl sm:text-3xl font-bold text-[#F5F0E6] leading-snug">
                  تابع أحدث إصدارات الكاتب{' '}
                  <span className="whitespace-nowrap">جهاد{'\u00A0'}حجاج</span>
                </h2>
                <p className="text-xs sm:text-sm text-[#D4BE94]/90 leading-relaxed">
                  اشترك ببريدك الإلكتروني ليصلك إشعار فور صدور الكتب والمؤلفات والسلاسل الجديدة في المكتبة الرقمية.
                </p>
              </div>

              <div className="lg:col-span-7">
                <form
                  onSubmit={handleNewsletterSubmit}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-3"
                >
                  <div className="sm:col-span-4">
                    <label htmlFor="footer-newsletter-name" className="sr-only">
                      الاسم (اختياري)
                    </label>
                    <input
                      id="footer-newsletter-name"
                      type="text"
                      value={newsletterName}
                      onChange={(e) => setNewsletterName(e.target.value)}
                      placeholder="الاسم (اختياري)"
                      disabled={newsletterLoading}
                      className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-[#193D33] text-[#F5F0E6] placeholder-[#D4BE94]/60 border border-[#B2945D]/40 focus:border-[#D4BE94] focus:outline-none rounded-sm"
                    />
                  </div>
                  <div className="sm:col-span-5">
                    <label htmlFor="footer-newsletter-email" className="sr-only">
                      البريد الإلكتروني
                    </label>
                    <input
                      id="footer-newsletter-email"
                      type="email"
                      required
                      dir="ltr"
                      value={newsletterEmail}
                      onChange={(e) => setNewsletterEmail(e.target.value)}
                      placeholder="name@example.com"
                      disabled={newsletterLoading}
                      className="w-full px-3.5 py-2.5 text-xs sm:text-sm text-right bg-[#193D33] text-[#F5F0E6] placeholder-[#D4BE94]/60 border border-[#B2945D]/40 focus:border-[#D4BE94] focus:outline-none rounded-sm"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <button
                      type="submit"
                      disabled={newsletterLoading}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold bg-[#B2945D] text-[#193D33] hover:bg-[#D4BE94] disabled:opacity-60 rounded-sm transition-colors whitespace-nowrap"
                    >
                      {newsletterLoading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                          <span>جاري التسجيل...</span>
                        </>
                      ) : (
                        <>
                          <Mail className="w-4 h-4 shrink-0" />
                          <span>اشترك الآن</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>

                {newsletterFeedback && (
                  <div
                    role="status"
                    className={`mt-3 px-3.5 py-2.5 rounded-sm text-xs flex items-center gap-2 ${
                      newsletterFeedback.type === 'success'
                        ? 'bg-emerald-950/60 border border-emerald-400/40 text-emerald-100'
                        : 'bg-red-950/60 border border-red-400/40 text-red-100'
                    }`}
                  >
                    {newsletterFeedback.type === 'success' && (
                      <Check className="w-4 h-4 text-emerald-300 shrink-0" />
                    )}
                    <span>{newsletterFeedback.text}</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-8 border-b border-[#B2945D]/20">
            <div className="md:col-span-5 space-y-3">
              <BrandLogo
                variant="stacked"
                light
                href="/"
                onClick={() => onNavigate({ page: 'home' })}
              />
              <p className="text-xs sm:text-sm text-[#D4BE94]/90 max-w-sm leading-relaxed pt-2">
                {settings.heroIntro}
              </p>
            </div>

            <div className="md:col-span-4 space-y-2">
              <h3 className="font-editorial text-lg font-bold text-[#D4BE94]">
                روابط سريعة
              </h3>
              <ul className="space-y-1.5 text-xs sm:text-sm text-[#F5F0E6]/85">
                <li>
                  <AppLink
                    route={{ page: 'home' }}
                    onNavigate={onNavigate}
                    className="hover:text-[#D4BE94]"
                  >
                    الصفحة الرئيسية
                  </AppLink>
                </li>
                <li>
                  <AppLink
                    route={{ page: 'books' }}
                    onNavigate={onNavigate}
                    className="hover:text-[#D4BE94]"
                  >
                    المكتبة الرقمية الشاملة
                  </AppLink>
                </li>
                <li>
                  <AppLink
                    route={{ page: 'bibliography' }}
                    onNavigate={onNavigate}
                    className="hover:text-[#D4BE94]"
                  >
                    فهرس المؤلفات الموثّق
                  </AppLink>
                </li>
                <li>
                  <AppLink
                    route={{ page: 'series_list' }}
                    onNavigate={onNavigate}
                    className="hover:text-[#D4BE94]"
                  >
                    سلاسل الكتب
                  </AppLink>
                </li>
                <li>
                  <AppLink
                    route={{ page: 'about' }}
                    onNavigate={onNavigate}
                    className="hover:text-[#D4BE94]"
                  >
                    السيرة الذاتية للكاتب
                  </AppLink>
                </li>
                <li>
                  <AppLink
                    route={{ page: 'faq' }}
                    onNavigate={onNavigate}
                    className="hover:text-[#D4BE94]"
                  >
                    أسئلة شائعة
                  </AppLink>
                </li>
                <li>
                  <AppLink
                    route={{ page: 'contact' }}
                    onNavigate={onNavigate}
                    className="hover:text-[#D4BE94]"
                  >
                    تواصل معنا
                  </AppLink>
                </li>
              </ul>
            </div>

            <div className="md:col-span-3 space-y-3">
              <h3 className="font-editorial text-lg font-bold text-[#D4BE94]">
                إعدادات العرض
              </h3>
              <div className="flex flex-col items-start gap-2.5 text-xs">
                <button
                  type="button"
                  onClick={onToggleDarkMode}
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-sm bg-[#122D25] border border-[#B2945D]/30 text-[#F5F0E6] hover:border-[#D4BE94] transition-colors"
                >
                  {darkMode ? <Sun className="w-4 h-4 text-[#D4BE94]" /> : <Moon className="w-4 h-4 text-[#D4BE94]" />}
                  <span>{darkMode ? 'تفعيل الوضع النهاري' : 'تفعيل الوضع الليلي المريح للقراءة'}</span>
                </button>

              </div>

              {/* Direct WhatsApp & Social Links if configured */}
              {(socialLinks.whatsapp || settings.contactPhone || Object.values(socialLinks).some(Boolean)) && (
                <div className="pt-2 space-y-2.5 text-xs text-[#D4BE94]">
                  {socialLinks.whatsapp && (
                    <div>
                      <a
                        href={socialLinks.whatsapp}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-2 px-3 py-2 rounded-sm bg-[#B2945D] text-[#193D33] font-semibold hover:bg-[#D4BE94] transition-colors"
                      >
                        <MessageCircle className="w-4 h-4 shrink-0" />
                        <span>واتساب مباشر{settings.contactPhone ? ` (${settings.contactPhone})` : ''}</span>
                      </a>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-3">
                    {socialLinks.facebook && (
                      <a href={socialLinks.facebook} target="_blank" rel="noreferrer" className="hover:underline">
                        فيسبوك
                      </a>
                    )}
                    {socialLinks.twitter && (
                      <a href={socialLinks.twitter} target="_blank" rel="noreferrer" className="hover:underline">
                        إكس (تويتر)
                      </a>
                    )}
                    {socialLinks.youtube && (
                      <a href={socialLinks.youtube} target="_blank" rel="noreferrer" className="hover:underline">
                        يوتيوب
                      </a>
                    )}
                    {socialLinks.telegram && (
                      <a href={socialLinks.telegram} target="_blank" rel="noreferrer" className="hover:underline">
                        تيليجرام
                      </a>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="pt-6 flex flex-wrap items-center justify-between gap-4 text-xs text-[#D4BE94]/80">
            <p>
              {settings.footerText ||
                'جميع الحقوق محفوظة © الموقع الرسمي للكاتب جهاد حجاج.'}
            </p>
            <p className="whitespace-nowrap">
              الكاتب جهاد{'\u00A0'}حجاج — المنصة الرقمية الرسمية
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
};
