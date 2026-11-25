import React, { useEffect } from 'react';
import { BookItem } from '../types/cms.ts';

interface SeoHeadProps {
  title?: string;
  description?: string;
  canonicalPath?: string;
  noIndex?: boolean;
  book?: BookItem | null;
  breadcrumbs?: Array<{ name: string; path: string }>;
}

export const SeoHead: React.FC<SeoHeadProps> = ({
  title,
  description,
  canonicalPath = '/',
  noIndex = false,
  book = null,
  breadcrumbs = [],
}) => {
  useEffect(() => {
    const officialBrand = 'الكاتب جهاد حجاج';
    const fullTitle = title
      ? `${title} | ${officialBrand}`
      : `${officialBrand} — الموقع الرسمي والمكتبة الرقمية`;
    const metaDesc =
      description ||
      'الموقع الشخصي الرسمي والمكتبة الرقمية الشاملة لمؤلفات الكاتب الصحفي والمؤلف جهاد حجاج.';

    document.title = fullTitle;

    const setMetaTag = (selector: string, attrName: 'name' | 'property', attrVal: string, content: string) => {
      let el = document.head.querySelector(selector) as HTMLMetaElement | null;
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attrName, attrVal);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    setMetaTag('meta[name="description"]', 'name', 'description', metaDesc);
    setMetaTag('meta[property="og:title"]', 'property', 'og:title', fullTitle);
    setMetaTag('meta[property="og:description"]', 'property', 'og:description', metaDesc);
    setMetaTag('meta[name="twitter:title"]', 'name', 'twitter:title', fullTitle);
    setMetaTag('meta[name="twitter:description"]', 'name', 'twitter:description', metaDesc);
    setMetaTag(
      'meta[name="robots"]',
      'name',
      'robots',
      noIndex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large, max-snippet:-1'
    );

    const origin = window.location.origin;
    const cleanUrl = `${origin}${canonicalPath.startsWith('/') ? canonicalPath : `/${canonicalPath}`}`;
    setMetaTag('meta[property="og:url"]', 'property', 'og:url', cleanUrl);

    let canonicalEl = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (noIndex) {
      canonicalEl?.remove();
    } else {
      if (!canonicalEl) {
        canonicalEl = document.createElement('link');
        canonicalEl.setAttribute('rel', 'canonical');
        document.head.appendChild(canonicalEl);
      }
      canonicalEl.setAttribute('href', cleanUrl);
    }

    // Schema.org JSON-LD is rendered per URL on the server (api/render.ts), which
    // is what search engines read; it is not rewritten on client-side navigation.
  }, [title, description, canonicalPath, noIndex]);

  return null;
};
