/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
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
import { PdfReaderModal } from './components/PdfReaderModal.tsx';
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

  // Active PDF Reader Book
  const [readingBook, setReadingBook] = useState<BookItem | null>(null);

  // Book detail payload: the bootstrap only carries listing fields, so the full
  // description is fetched on demand for the active book page.
  const [detailBook, setDetailBook] = useState<BookItem | null>(null);
  const [detailLoading, setDetailLoading] = useState<boolean>(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  // Auth State (Token kept strictly in memory per security guidelines)
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<AdminUserItem | null>(null);

  // Session ID in memory for analytics deduplication
  const [sessionId] = useState<string>(() => `sess_${Math.random().toString(36).slice(2, 11)}`);

  const fetchPublicBootstrap = useCallback(async () => {
    try {
      setBootstrapError(null);
      const res = await fetch('/api/public/bootstrap');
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

  // Firebase Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        setAuthToken(null);
        setCurrentUser(null);
        setAuthLoading(false);
        return;
      }
      try {
        const token = await firebaseUser.getIdToken();
        setAuthToken(token);
        const res = await fetch('/api/auth/me', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          setCurrentUser(data.user);
        } else {
          setCurrentUser(null);
        }
      } catch (err) {
        console.error('Error syncing user session:', err);
        setCurrentUser(null);
      } finally {
        setAuthLoading(false);
      }
    });
    return () => unsubscribe();
  }, []);

  // Track real public analytics events & check slug redirects
  const trackEvent = useCallback(
    async (
      eventType: 'page_view' | 'book_view' | 'reader_open' | 'book_download',
      extra: { path?: string; bookId?: number; categoryId?: number; seriesId?: number } = {}
    ) => {
      try {
        await fetch('/api/public/analytics', {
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
      } else {
        // Check if slug was changed and has a redirect
        fetch(`/api/public/redirect?type=book&slug=${encodeURIComponent(publicRoute.slug)}`)
          .then((r) => r.json())
          .then((d) => {
            if (d?.newSlug) {
              handleNavigatePublic({ page: 'book_detail', slug: d.newSlug });
            }
          })
          .catch(() => {});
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
    let cancelled = false;
    setDetailBook((prev) => (prev && prev.slug === slug ? prev : null));
    setDetailError(null);
    setDetailLoading(true);

    (async () => {
      try {
        const res = await fetch(`/api/public/books/${encodeURIComponent(slug)}`);
        if (cancelled) return;
        if (res.status === 404) {
          // The slug may have been renamed; follow the server-side redirect.
          try {
            const redirectRes = await fetch(
              `/api/public/redirect?type=book&slug=${encodeURIComponent(slug)}`
            );
            const redirectData = await redirectRes.json();
            if (!cancelled && redirectData?.newSlug && redirectData.newSlug !== slug) {
              handleNavigatePublic({ page: 'book_detail', slug: redirectData.newSlug });
              return;
            }
          } catch {
            // Ignore redirect lookup failures and show the not-found state.
          }
          if (!cancelled) setDetailError('not_found');
          return;
        }
        if (!res.ok) {
          throw new Error('تعذر تحميل تفاصيل الكتاب الكاملة.');
        }
        const data = await res.json();
        if (!cancelled) setDetailBook(data?.book ?? null);
      } catch (err: any) {
        if (!cancelled) setDetailError(err?.message || 'تعذر تحميل تفاصيل الكتاب الكاملة.');
      } finally {
        if (!cancelled) setDetailLoading(false);
      }
    })();

    return () => {
      cancelled = true;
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
    try {
      setAuthLoading(true);
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      console.error('Google Sign-In failed:', err);
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    setAuthToken(null);
    setCurrentUser(null);
  };

  const handleOpenReader = (book: BookItem) => {
    setReadingBook(book);
    if (!isAdminView) {
      trackEvent('reader_open', {
        path: `/book/${book.slug}/read`,
        bookId: book.id,
      });
    }
  };

  const handleDownloadBook = (book: BookItem) => {
    if (!isAdminView) {
      trackEvent('book_download', {
        path: `/book/${book.slug}/download`,
        bookId: book.id,
      });
    }
    const tokenQuery = authToken ? `?token=${encodeURIComponent(authToken)}` : '';
    const link = document.createElement('a');
    link.href = `/api/books/${book.id}/download-pdf${tokenQuery}`;
    link.setAttribute('download', `${book.title}.pdf`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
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
        title: b ? b.seoTitle || b.title : 'تفاصيل الكتاب',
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
          title: cat ? `قسم ${cat.name}` : 'المكتبة الرقمية',
          description: cat?.description || undefined,
          canonicalPath: `/category/${publicRoute.categorySlug}`,
        };
      }
      return {
        title: 'المكتبة الرقمية وجميع المؤلفات',
        canonicalPath: '/books',
      };
    }
    if (publicRoute.page === 'series_list') {
      return {
        title: 'سلاسل الكتب والموسوعات',
        canonicalPath: '/series',
      };
    }
    if (publicRoute.page === 'series_detail') {
      const s = series.find((item) => item.slug === publicRoute.slug);
      return {
        title: s ? `سلسلة ${s.title}` : 'تفاصيل السلسلة',
        description: s?.description || undefined,
        canonicalPath: `/series/${publicRoute.slug}`,
      };
    }
    if (publicRoute.page === 'about') {
      return {
        title: 'السيرة الذاتية والمسيرة الأدبية والصحفية',
        description: authorProfile?.shortBio,
        canonicalPath: '/about',
      };
    }
    if (publicRoute.page === 'contact') {
      return {
        title: 'تواصل معنا',
        canonicalPath: '/contact',
      };
    }
    return {
      canonicalPath: '/',
      description: settings?.heroIntro,
    };
  })();

  if (loadingBootstrap) {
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

  if (bootstrapError || !settings || !authorProfile) {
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
          authToken={authToken}
          onLoginGoogle={handleLoginGoogle}
          onLogout={handleLogout}
          onBackToSite={() => handleNavigatePublic({ page: 'home' })}
          onPreviewBookPdf={(book) => handleOpenReader(book)}
          onRefreshPublicData={fetchPublicBootstrap}
        />
      ) : (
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
      )}

      {readingBook && (
        <PdfReaderModal
          book={readingBook}
          authToken={authToken}
          onClose={() => setReadingBook(null)}
          onDownload={handleDownloadBook}
        />
      )}
    </>
  );
}
