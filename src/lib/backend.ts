const backendOrigin = (import.meta.env.VITE_API_ORIGIN || '').replace(/\/+$/, '');

export function backendUrl(path: string): string {
  return `${backendOrigin}${path}`;
}

export function assetUrl(url: string): string {
  return url.startsWith('/uploads/') ? backendUrl(url) : url;
}

export function backendFetch(path: string, options?: RequestInit) {
  return fetch(backendUrl(path), options);
}
