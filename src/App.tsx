/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { backendFetch, backendUrl } from './lib/backend.ts';
import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
  AdminUserItem,
  ArticleItem,
  AuthorProfileData,
  BookItem,
  CategoryItem,
  SeriesItem,
  SiteSettingsData,
} from './types/cms.ts';
import { PublicViews } from './components/PublicViews.tsx';
import { SeoHead } from './components/SeoHead.tsx';
import { PublicRoute, parsePathnameToRoute, routeToPathname } from './lib/routes.ts';
import {
  ABOUT_DESCRIPTION,
  ABOUT_TITLE,
  ADMIN_TITLE,
  ARCHIVE_DESCRIPTION,
  ARCHIVE_TITLE,
  BOOKS_DESCRIPTION,
  BOOKS_TITLE,
  CONTACT_DESCRIPTION,
  CONTACT_TITLE,
  FAQ_DESCRIPTION,
  FAQ_TITLE,
  HOME_DESCRIPTION,
  HOME_TITLE,
  NOT_FOUND_TITLE,
  SERIES_LIST_DESCRIPTION,
  SERIES_LIST_TITLE,
  getBookDescription,
  getBookTitle,
  getCategoryDescription,
  getCategoryTitle,
  getSeriesDescription,
  getSeriesTitle,
} from './lib/seo.ts';
import { BIBLIOGRAPHY_DESCRIPTION, BIBLIOGRAPHY_TITLE } from './lib/bibliography.ts';
import { Loader2 } from 'lucide-react';

const AdminDashboard = React.lazy(() =>
  import('./components/AdminDashboard.tsx').then((m) => ({ default: m.AdminDashboard }))
);

const loadFirebaseAuth = () =>
  Promise.all([import('firebase/auth'), import('./lib/firebase.ts')]);

interface BootstrapPayload {
  settings: SiteSettingsData;
  authorProfile: AuthorProfileData;
  categories: CategoryItem[];
  series: SeriesItem[];
  books: BookItem[];
  articles: ArticleItem[];
}

function readInitialBootstrap(): BootstrapPayload | null {
  if (typeof document === 'undefined') return null;
  const el = document.getElementById('__BOOTSTRAP__');
  if (!el?.textContent) return null;
  try {
    const data = JSON.parse(el.textContent);
    if (data && data.settings && data.authorProfile) {
      return {
        settings: data.settings,
        authorProfile: data.authorProfile,
        categories: data.categories || [],
        series: data.series || [],
        books: data.books || [],
        articles: data.articles || [],
      };
    }
  } catch {
    // Ignore malformed bootstrap script and fall back to network fetch.
  }
  return null;
}

export default function App() {
  const initialParsed = parsePathnameToRoute(window.location.pathname);
  const [isAdminView, setIsAdminView] = useState<boolean>(initialParsed.isAdmin);
  const [publicRoute, setPublicRoute] = useState<PublicRoute>(
    initialParsed.publicRoute
  );
  const [darkMode, setDarkMode] = useState<boolean>(false);

  // Public Data State — seeded from SSR __BOOTSTRAP__ when available so visitors
  // render immediately with no spinner, then revalidated in the background.
  const [initialBootstrap] = useState<BootstrapPayload | null>(() => readInitialBootstrap());
  const hasBootstrapDataRef = useRef<boolean>(Boolean(initialBootstrap));
  const [loadingBootstrap, setLoadingBootstrap] = useState<boolean>(!initialBootstrap);
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);
  const [settings, setSettings] = useState<SiteSettingsData | null>(
    initialBootstrap?.settings ?? null
  );
  const [authorProfile, setAuthorProfile] = useState<AuthorProfileData | null>(
    initialBootstrap?.authorProfile ?? null
  );
  const [categories, setCategories] = useState<CategoryItem[]>(
    initialBootstrap?.categories ?? []
  );
  const [series, setSeries] = useState<SeriesItem[]>(
    initialBootstrap?.series ?? []
  );
  const [books, setBooks] = useState<BookItem[]>(
    initialBootstrap?.books ?? []
  );
  const [articles, setArticles] = useState<ArticleItem[]>(
    initialBootstrap?.articles ?? []
  );

  // Book detail payload: the bootstrap only carries listing fields, so the full
  // description is fetched on demand for the active book page.
  const [detailBook, setDetailBook] = useState<BookItem | null>(null);
  const [detailLoading, setDetailLoading] = useState<boolean>(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  // Auth State (Token kept strictly in memory per security guidelines; Firebase loaded on /admin only)
  const [authLoading, setAuthLoading] = useState<boolean>(initialParsed.isAdmin);
  const [authError, setAuthError] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<AdminUserItem | null>(null);

  // Session ID in memory for analytics deduplication
  const [sessionId] = useState<string>(() => `sess_${Math.random().toString(36).slice(2, 11)}`);

  const fetchPublicBootstrap = useCallback(async () => {
    try {
      setBootstrapError(null);
      const res = await backendFetch('/api/public/bootstrap');
      if (!res.ok) {
        throw new Error('تعذر الاتصال بالخادم لتحميل بيانات المكتبة.');
      }
      const data = await res.json();
      setSettings(data.settings);
      setAuthorProfile(data.authorProfile);
      setCategories(data.categories || []);
      setSeries(data.series || []);
      setBooks(data.books || []);
      setArticles(data.articles || []);
      hasBootstrapDataRef.current = Boolean(data.settings && data.authorProfile);
    } catch (err: any) {
      // Keep already-rendered SSR bootstrap data if background revalidation fails.
      if (!hasBootstrapDataRef.current) {
        setBootstrapError(err.message || 'تعذر تحميل بيانات الموقع.');
      }
    } finally {
      setLoadingBootstrap(false);
    }
  }, []);

  useEffect(() => {
    fetchPublicBootstrap();
  }, [fetchPublicBootstrap]);

  // Toggle dark class on documentElement
  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  // Listen to browser back/forward buttons
  useEffect(() => {
    const handlePopState = () => {
      const parsed = parsePathnameToRoute(window.location.pathname);
      setIsAdminView(parsed.isAdmin);
      setPublicRoute(parsed.publicRoute);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Load Firebase Auth dynamically ONLY when visiting /admin so public visitors
  // never download firebase/auth or trigger Google auth iframes.
  useEffect(() => {
    if (!isAdminView) return;

    let active = true;
    let sessionRequest: AbortController | undefined;
    let unsubscribe: (() => void) | undefined;

    setAuthLoading(true);
    loadFirebaseAuth()
      .then(([{ onIdTokenChanged }, { auth }]) => {
        if (!active) return;
        unsubscribe = onIdTokenChanged(auth, async (firebaseUser) => {
          sessionRequest?.abort();
          const request = new AbortController();
          sessionRequest = request;
          if (!firebaseUser) {
            setAuthToken(null);
            setCurrentUser(null);
            setAuthLoading(false);
            return;
          }
          try {
            const token = await firebaseUser.getIdToken();
            if (request.signal.aborted) return;
            const res = await backendFetch('/api/auth/me', {
              headers: { Authorization: `Bearer ${token}` },
              signal: request.signal,
            });
            const data = await res.json();
            if (request.signal.aborted) return;
            if (!res.ok) throw new Error(data.error || 'تعذر التحقق من جلسة الإدارة.');
            setAuthToken(token);
            setCurrentUser(data.user);
            setAuthError(null);
          } catch (error) {
            if (request.signal.aborted) return;
            setAuthToken(null);
            setCurrentUser(null);
            setAuthError(error instanceof Error ? error.message : 'تعذر الاتصال بخادم الإدارة.');
          } finally {
            if (!request.signal.aborted) setAuthLoading(false);
          }
        });
      })
      .catch((error) => {
        if (!active) return;
        setAuthError(error instanceof Error ? error.message : 'تعذر تحميل نظام المصادقة.');
        setAuthLoading(false);
      });

    return () => {
      active = false;
      sessionRequest?.abort();
      unsubscribe?.();
    };
  }, [isAdminView]);

  // Track real public analytics events & check slug redirects
  const trackEvent = useCallback(
    async (
      eventType: 'page_view' | 'book_view' | 'reader_open' | 'book_download',
      extra: { path?: string; bookId?: number; categoryId?: number; seriesId?: number } = {}
    ) => {
      try {
        await backendFetch('/api/public/analytics', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            eventType,
            path: extra.path || window.location.pathname,
            bookId: extra.bookId || null,
            categoryId: extra.categoryId || null,
            seriesId: extra.seriesId || null,
            sessionId,
            referrer: document.referrer || 'زيارة مباشرة',
          }),
        });
      } catch {
        // Ignore analytics network errors silently
      }
    },
    [sessionId]
  );

  useEffect(() => {
    if (isAdminView || loadingBootstrap || publicRoute.page === 'not_found') return;
    const path = routeToPathname(publicRoute);

    if (publicRoute.page === 'book_detail') {
      const matched = books.find((b) => b.slug === publicRoute.slug);
      if (matched) {
        trackEvent('book_view', { path, bookId: matched.id });
      }
    } else {
      trackEvent('page_view', { path });
    }
  }, [isAdminView, publicRoute, loadingBootstrap, books, trackEvent]);

  const handleNavigatePublic = (nextRoute: PublicRoute) => {
    setIsAdminView(false);
    setPublicRoute(nextRoute);
    const targetPath = routeToPathname(nextRoute);
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Fetch the full book detail (including fullDescription) when a book page is
  // opened; bootstrap books no longer carry the long description.
  useEffect(() => {
    if (isAdminView || publicRoute.page !== 'book_detail') {
      setDetailBook(null);
      setDetailError(null);
      setDetailLoading(false);
      return;
    }

    const slug = publicRoute.slug;
    const controller = new AbortController();
    const { signal } = controller;
    setDetailBook((prev) => (prev && prev.slug === slug ? prev : null));
    setDetailError(null);
    setDetailLoading(true);

    (async () => {
      try {
        const res = await backendFetch(`/api/public/books/${encodeURIComponent(slug)}`, { signal });
        if (signal.aborted) return;
        if (res.status === 404) {
          // The slug may have been renamed; follow the server-side redirect.
          try {
            const redirectRes = await backendFetch(
              `/api/public/redirect?type=book&slug=${encodeURIComponent(slug)}`,
              { signal }
            );
            const redirectData = await redirectRes.json();
            if (!signal.aborted && redirectData?.newSlug && redirectData.newSlug !== slug) {
              handleNavigatePublic({ page: 'book_detail', slug: redirectData.newSlug });
              return;
            }
          } catch {
            // Ignore redirect lookup failures and show the not-found state.
          }
          if (!signal.aborted) setDetailError('not_found');
          return;
        }
        if (!res.ok) {
          throw new Error('تعذر تحميل تفاصيل الكتاب الكاملة.');
        }
        const data = await res.json();
        if (!signal.aborted) setDetailBook(data?.book ?? null);
      } catch (err: any) {
        if (!signal.aborted) setDetailError(err?.message || 'تعذر تحميل تفاصيل الكتاب الكاملة.');
      } finally {
        if (!signal.aborted) setDetailLoading(false);
      }
    })();

    return () => {
      controller.abort();
    };
  }, [isAdminView, publicRoute]);

  const handleOpenAdmin = () => {
    setIsAdminView(true);
    if (window.location.pathname !== '/admin') {
      window.history.pushState({}, '', '/admin');
    }
    window.scrollTo({ top: 0 });
  };

  const handleLoginGoogle = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const [{ signInWithPopup }, { auth, googleAuthProvider }] = await loadFirebaseAuth();
      await signInWithPopup(auth, googleAuthProvider);
    } catch (error) {
      const code = (error as { code?: string }).code;
      const message = code === 'auth/popup-blocked'
        ? 'المتصفح منع نافذة تسجيل الدخول. اسمح بالنوافذ المنبثقة وحاول مرة تانية.'
        : code === 'auth/unauthorized-domain'
          ? 'نطاق الموقع غير مفعّل لتسجيل الدخول. تواصل مع مدير الموقع.'
          : 'تعذر تسجيل الدخول عبر Google. حاول مرة تانية.';
      setAuthError(message);
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    const [{ signOut }, { auth }] = await loadFirebaseAuth();
    await signOut(auth);
    setAuthToken(null);
    setCurrentUser(null);
    setAuthError(null);
  };

  const handleOpenReader = (book: BookItem) => {
    setPdfError(null);
    const path = `/api/books/${book.id}/read-pdf`;
    if (!isAdminView) {
      window.open(backendUrl(path), '_blank', 'noopener,noreferrer');
      void trackEvent('reader_open', { path: `/book/${book.slug}/read`, bookId: book.id });
      return;
    }

    const viewer = window.open('about:blank', '_blank');
    if (!viewer) {
      setPdfError('المتصفح منع نافذة المعاينة. اسمح بالنوافذ المنبثقة وحاول مرة تانية.');
      return;
    }
    viewer.opener = null;
    void (async () => {
      try {
        const [, { auth }] = await loadFirebaseAuth();
        const token = await auth.currentUser?.getIdToken();
        if (!token) throw new Error('سجّل الدخول تاني عشان تفتح المعاينة.');
        const response = await backendFetch(`/api/admin/books/${book.id}/pdf-ticket`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'تعذر فتح معاينة الكتاب.');
        viewer.location.replace(backendUrl(`${path}?preview=${encodeURIComponent(data.ticket)}`));
      } catch (error) {
        viewer.close();
        setPdfError(error instanceof Error ? error.message : 'تعذر فتح معاينة الكتاب.');
      }
    })();
  };

  const handleDownloadBook = (book: BookItem) => {
    void trackEvent('book_download', { path: `/book/${book.slug}/download`, bookId: book.id });
    const link = document.createElement('a');
    link.href = backendUrl(`/api/books/${book.id}/download-pdf`);
    link.click();
  };

  // Compute dynamic SEO metadata based on active route (aligned 1:1 with api/render.ts)
  const seoProps = (() => {
    if (isAdminView) {
      return {
        title: ADMIN_TITLE,
        description: HOME_DESCRIPTION,
        canonicalPath: '/admin',
        noIndex: true,
      };
    }
    if (publicRoute.page === 'not_found') {
      return {
        title: NOT_FOUND_TITLE,
        description: HOME_DESCRIPTION,
        canonicalPath: publicRoute.path || '/404',
        noIndex: true,
      };
    }
    if (publicRoute.page === 'book_detail') {
      const listedBook = books.find((item) => item.slug === publicRoute.slug) || null;
      const b =
        detailBook && detailBook.slug === publicRoute.slug ? detailBook : listedBook;
      return {
        title: b ? getBookTitle(b.title, b.seoTitle) : NOT_FOUND_TITLE,
        description: b
          ? getBookDescription(b.title, b.seoDescription, b.shortDescription)
          : HOME_DESCRIPTION,
        canonicalPath: `/book/${encodeURIComponent(publicRoute.slug)}`,
        noIndex: detailError === 'not_found',
        book: b,
        breadcrumbs: b
          ? [
              { name: 'الرئيسية', path: '/' },
              { name: 'المؤلفات', path: '/books' },
              { name: b.title, path: `/book/${b.slug}` },
            ]
          : [],
      };
    }
    if (publicRoute.page === 'books') {
      if (publicRoute.categorySlug) {
        const cat = categories.find((c) => c.slug === publicRoute.categorySlug);
        return {
          title: cat ? getCategoryTitle(cat.name) : NOT_FOUND_TITLE,
          description: cat
            ? getCategoryDescription(cat.name, cat.description)
            : HOME_DESCRIPTION,
          canonicalPath: `/category/${encodeURIComponent(publicRoute.categorySlug)}`,
          noIndex: categories.length > 0 && !cat,
        };
      }
      return {
        title: BOOKS_TITLE,
        description: BOOKS_DESCRIPTION,
        canonicalPath: '/books',
      };
    }
    if (publicRoute.page === 'bibliography') {
      return {
        title: BIBLIOGRAPHY_TITLE,
        description: BIBLIOGRAPHY_DESCRIPTION,
        canonicalPath: '/bibliography',
      };
    }
    if (publicRoute.page === 'series_list') {
      return {
        title: SERIES_LIST_TITLE,
        description: SERIES_LIST_DESCRIPTION,
        canonicalPath: '/series',
      };
    }
    if (publicRoute.page === 'series_detail') {
      const s = series.find((item) => item.slug === publicRoute.slug);
      return {
        title: s ? getSeriesTitle(s.title) : NOT_FOUND_TITLE,
        description: s ? getSeriesDescription(s.title, s.description) : HOME_DESCRIPTION,
        canonicalPath: `/series/${encodeURIComponent(publicRoute.slug)}`,
        noIndex: !loadingBootstrap && !s,
      };
    }
    if (publicRoute.page === 'about') {
      return {
        title: ABOUT_TITLE,
        description: ABOUT_DESCRIPTION,
        canonicalPath: '/about',
      };
    }
    if (publicRoute.page === 'faq') {
      return {
        title: FAQ_TITLE,
        description: FAQ_DESCRIPTION,
        canonicalPath: '/faq',
      };
    }
    if (publicRoute.page === 'archive') {
      return {
        title: ARCHIVE_TITLE,
        description: ARCHIVE_DESCRIPTION,
        canonicalPath: '/archive',
        noIndex: settings?.archivePublicEnabled !== true,
      };
    }
    if (publicRoute.page === 'contact') {
      return {
        title: CONTACT_TITLE,
        description: CONTACT_DESCRIPTION,
        canonicalPath: '/contact',
      };
    }
    return {
      title: HOME_TITLE,
      description: HOME_DESCRIPTION,
      canonicalPath: '/',
    };
  })();

  if (!isAdminView && loadingBootstrap) {
    return (
      <div className="min-h-screen bg-[#F5F0E6] text-[#262724] flex flex-col items-center justify-center p-6 text-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#193D33] mb-3" />
        <p className="font-editorial text-xl font-bold">
          الكاتب جهاد{'\u00A0'}حجاج
        </p>
        <p className="text-xs text-[#5C5D57] mt-1">
          جاري تحميل الموقع الرسمي والمكتبة الرقمية...
        </p>
      </div>
    );
  }

  if (!isAdminView && (bootstrapError || !settings || !authorProfile)) {
    return (
      <div className="min-h-screen bg-[#F5F0E6] text-[#262724] flex flex-col items-center justify-center p-6 text-center">
        <h1 className="font-editorial text-2xl font-bold mb-2">
          تعذر تحميل بيانات المنصة
        </h1>
        <p className="text-xs text-[#5C5D57] mb-4">
          {bootstrapError || 'حدث خطأ غير متوقع في الاتصال بقاعدة البيانات.'}
        </p>
        <button
          type="button"
          onClick={fetchPublicBootstrap}
          className="px-5 py-2 text-xs font-semibold bg-[#193D33] text-[#F5F0E6] rounded-sm"
        >
          إعادة المحاولة
        </button>
      </div>
    );
  }

  return (
    <>
      <SeoHead {...seoProps} />

      {isAdminView ? (
        <Suspense
          fallback={
            <div className="min-h-screen bg-[#F5F0E6] text-[#262724] flex flex-col items-center justify-center p-6 text-center">
              <Loader2 className="w-8 h-8 animate-spin text-[#193D33] mb-3" />
              <p className="text-xs text-[#5C5D57]">جاري تحميل لوحة التحكم...</p>
            </div>
          }
        >
          <AdminDashboard
            currentUser={currentUser}
            authLoading={authLoading}
            authError={authError}
            pdfError={pdfError}
            authToken={authToken}
            onLoginGoogle={handleLoginGoogle}
            onLogout={handleLogout}
            onBackToSite={() => handleNavigatePublic({ page: 'home' })}
            onPreviewBookPdf={(book) => handleOpenReader(book)}
            onRefreshPublicData={fetchPublicBootstrap}
          />
        </Suspense>
      ) : settings && authorProfile ? (
        <PublicViews
          route={publicRoute}
          onNavigate={handleNavigatePublic}
          onOpenAdmin={handleOpenAdmin}
          onReadBook={handleOpenReader}
          onDownloadBook={handleDownloadBook}
          settings={settings}
          authorProfile={authorProfile}
          categories={categories}
          series={series}
          books={books}
          articles={articles}
          detailBook={detailBook}
          detailLoading={detailLoading}
          detailError={detailError}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((d) => !d)}
          isAdminLoggedIn={Boolean(
            currentUser && ['super_admin', 'admin', 'editor'].includes(currentUser.role)
          )}
        />
      ) : null}
    </>
  );
}
