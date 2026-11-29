const backendOrigin = (import.meta.env.VITE_API_ORIGIN || '').replace(/\/+$/, '');

export function backendUrl(path: string): string {
  return `${backendOrigin}${path}`;
}

// Covers and portraits are proxied by vercel.ts (`/uploads/*` -> API), so keeping
// them relative means every image is served from gehadhagag.com itself — the host
// Google Images and social crawlers attribute to the official site. Absolute URLs
// that point at the API host are normalised back to the same-origin path.
export function assetUrl(url: string): string {
  if (!url) return url;
  if (url.startsWith('/uploads/')) return url;
  if (backendOrigin && url.startsWith(`${backendOrigin}/`)) {
    return url.slice(backendOrigin.length);
  }
  return url;
}

export function backendFetch(path: string, options?: RequestInit) {
  return fetch(backendUrl(path), options);
}
