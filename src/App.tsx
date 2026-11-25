/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { backendFetch, backendUrl } from './lib/backend.ts';
import React, { useCallback, useEffect, useState } from 'react';
import { onIdTokenChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleAuthProvider } from './lib/firebase.ts';
import {
  AdminUserItem,
  ArticleItem,
  AuthorProfileData,
  BookItem,
  CategoryItem,
  SeriesItem,
  SiteSettingsData,
} from './types/cms.ts';
import { PublicRoute, PublicViews } from './components/PublicViews.tsx';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { SeoHead } from './components/SeoHead.tsx';
import { Loader2 } from 'lucide-react';

function parsePathnameToRoute(pathname: string): {
  isAdmin: boolean;
  publicRoute: PublicRoute;
} {
  const clean = decodeURIComponent(pathname).replace(/\/+$/, '') || '/';
  if (clean === '/admin' || clean.startsWith('/admin/')) {
    return { isAdmin: true, publicRoute: { page: 'home' } };
  }
  if (clean === '/books') {
    return { isAdmin: false, publicRoute: { page: 'books' } };
  }
  if (clean.startsWith('/category/')) {
    const slug = clean.replace('/category/', '');
    return { isAdmin: false, publicRoute: { page: 'books', categorySlug: slug } };
  }
  if (clean.startsWith('/book/')) {
    const slug = clean.replace('/book/', '');
    return { isAdmin: false, publicRoute: { page: 'book_detail', slug } };
  }
  if (clean === '/series') {
    return { isAdmin: false, publicRoute: { page: 'series_list' } };
  }
  if (clean.startsWith('/series/')) {
    const slug = clean.replace('/series/', '');
    return { isAdmin: false, publicRoute: { page: 'series_detail', slug } };
  }
  if (clean === '/about') {
    return { isAdmin: false, publicRoute: { page: 'about' } };
  }
  if (clean === '/archive') {
    return { isAdmin: false, publicRoute: { page: 'archive' } };
  }
  if (clean === '/contact') {
    return { isAdmin: false, publicRoute: { page: 'contact' } };
  }
  return { isAdmin: false, publicRoute: { page: 'home' } };
}

function routeToPathname(route: PublicRoute): string {
  switch (route.page) {
    case 'home':
      return '/';
    case 'books':
      return route.categorySlug
        ? `/category/${encodeURIComponent(route.categorySlug)}`
        : '/books';
    case 'book_detail':
      return `/book/${encodeURIComponent(route.slug)}`;
    case 'series_list':
      return '/series';
    case 'series_detail':
      return `/series/${encodeURIComponent(route.slug)}`;
    case 'about':
      return '/about';
    case 'archive':
      return '/archive';
    case 'contact':
      return '/contact';
  }
}

export default function App() {
  const initialParsed = parsePathnameToRoute(window.location.pathname);
  const [isAdminView, setIsAdminView] = useState<boolean>(initialParsed.isAdmin);
  const [publicRoute, setPublicRoute] = useState<PublicRoute>(
    initialParsed.publicRoute
  );
  const [darkMode, setDarkMode] = useState<boolean>(false);

  // Public Data State
  const [loadingBootstrap, setLoadingBootstrap] = useState<boolean>(true);
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);
  const [settings, setSettings] = useState<SiteSettingsData | null>(null);
  const [authorProfile, setAuthorProfile] = useState<AuthorProfileData | null>(null);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [series, setSeries] = useState<SeriesItem[]>([]);
  const [books, setBooks] = useState<BookItem[]>([]);
  const [articles, setArticles] = useState<ArticleItem[]>([]);

  // Book detail payload: the bootstrap only carries listing fields, so the full
  // description is fetched on demand for the active book page.
  const [detailBook, setDetailBook] = useState<BookItem | null>(null);
  const [detailLoading, setDetailLoading] = useState<boolean>(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  // Auth State (Token kept strictly in memory per security guidelines)
  const [authLoading, setAuthLoading] = useState<boolean>(true);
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
    } catch (err: any) {
      setBootstrapError(err.message || 'تعذر تحميل بيانات الموقع.');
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

  useEffect(() => {
    let sessionRequest: AbortController | undefined;
    const unsubscribe = onIdTokenChanged(auth, async (firebaseUser) => {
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
    return () => {
      sessionRequest?.abort();
      unsubscribe();
    };
  }, []);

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
    if (isAdminView || loadingBootstrap) return;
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

  // Compute dynamic SEO metadata based on active route
  const seoProps = (() => {
    if (isAdminView) {
      return {
        title: 'لوحة التحكم والإدارة',
        canonicalPath: '/admin',
        noIndex: true,
      };
    }
    if (publicRoute.page === 'book_detail') {
      const listedBook = books.find((item) => item.slug === publicRoute.slug) || null;
      const b =
        detailBook && detailBook.slug === publicRoute.slug ? detailBook : listedBook;
      return {
        title: b ? `${b.seoTitle || `كتاب ${b.title}`} — جهاد حجاج` : 'تفاصيل الكتاب',
        description: b ? b.seoDescription || b.shortDescription || undefined : undefined,
        canonicalPath: `/book/${publicRoute.slug}`,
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
          title: cat ? `${cat.name} — كتب جهاد حجاج` : 'المكتبة الرقمية',
          description: cat?.description || undefined,
          canonicalPath: `/category/${publicRoute.categorySlug}`,
        };
      }
      return {
        title: 'المكتبة الرقمية وجميع مؤلفات جهاد حجاج',
        canonicalPath: '/books',
      };
    }
    if (publicRoute.page === 'series_list') {
      return {
        title: 'سلاسل كتب جهاد حجاج',
        canonicalPath: '/series',
      };
    }
    if (publicRoute.page === 'series_detail') {
      const s = series.find((item) => item.slug === publicRoute.slug);
      return {
        title: s ? `سلسلة ${s.title} — جهاد حجاج` : 'تفاصيل السلسلة',
        description: s?.description || undefined,
        canonicalPath: `/series/${publicRoute.slug}`,
      };
    }
    if (publicRoute.page === 'about') {
      return {
        title: 'السيرة الذاتية للكاتب جهاد حجاج',
        description: authorProfile?.shortBio,
        canonicalPath: '/about',
      };
    }
    if (publicRoute.page === 'contact') {
      return {
        title: 'تواصل مع الكاتب جهاد حجاج',
        canonicalPath: '/contact',
      };
    }
    return {
      canonicalPath: '/',
      description: settings?.heroIntro,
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
