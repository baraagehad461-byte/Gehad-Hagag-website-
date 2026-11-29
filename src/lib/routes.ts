export type PublicRoute =
  | { page: 'home' }
  | { page: 'books'; categorySlug?: string; search?: string }
  | { page: 'book_detail'; slug: string }
  | { page: 'bibliography' }
  | { page: 'series_list' }
  | { page: 'series_detail'; slug: string }
  | { page: 'about' }
  | { page: 'faq' }
  | { page: 'archive' }
  | { page: 'contact' }
  | { page: 'not_found'; path?: string };

export function parsePathnameToRoute(pathname: string): {
  isAdmin: boolean;
  publicRoute: PublicRoute;
} {
  let decoded = pathname;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    decoded = pathname;
  }
  const clean = decoded.replace(/\/+$/, '') || '/';

  if (clean === '/') {
    return { isAdmin: false, publicRoute: { page: 'home' } };
  }
  if (clean === '/admin' || clean.startsWith('/admin/')) {
    return { isAdmin: true, publicRoute: { page: 'home' } };
  }
  if (clean === '/books') {
    return { isAdmin: false, publicRoute: { page: 'books' } };
  }
  if (clean === '/bibliography') {
    return { isAdmin: false, publicRoute: { page: 'bibliography' } };
  }
  const categoryMatch = clean.match(/^\/category\/([^/]+)$/);
  if (categoryMatch) {
    return { isAdmin: false, publicRoute: { page: 'books', categorySlug: categoryMatch[1] } };
  }
  const bookMatch = clean.match(/^\/book\/([^/]+)$/);
  if (bookMatch) {
    return { isAdmin: false, publicRoute: { page: 'book_detail', slug: bookMatch[1] } };
  }
  if (clean === '/series') {
    return { isAdmin: false, publicRoute: { page: 'series_list' } };
  }
  const seriesMatch = clean.match(/^\/series\/([^/]+)$/);
  if (seriesMatch) {
    return { isAdmin: false, publicRoute: { page: 'series_detail', slug: seriesMatch[1] } };
  }
  if (clean === '/about') {
    return { isAdmin: false, publicRoute: { page: 'about' } };
  }
  if (clean === '/faq') {
    return { isAdmin: false, publicRoute: { page: 'faq' } };
  }
  if (clean === '/archive') {
    return { isAdmin: false, publicRoute: { page: 'archive' } };
  }
  if (clean === '/contact') {
    return { isAdmin: false, publicRoute: { page: 'contact' } };
  }
  return { isAdmin: false, publicRoute: { page: 'not_found', path: clean } };
}

export function routeToPathname(route: PublicRoute): string {
  switch (route.page) {
    case 'home':
      return '/';
    case 'books':
      return route.categorySlug
        ? `/category/${encodeURIComponent(route.categorySlug)}`
        : '/books';
    case 'book_detail':
      return `/book/${encodeURIComponent(route.slug)}`;
    case 'bibliography':
      return '/bibliography';
    case 'series_list':
      return '/series';
    case 'series_detail':
      return `/series/${encodeURIComponent(route.slug)}`;
    case 'about':
      return '/about';
    case 'faq':
      return '/faq';
    case 'archive':
      return '/archive';
    case 'contact':
      return '/contact';
    case 'not_found':
      return route.path || '/404';
  }
}
