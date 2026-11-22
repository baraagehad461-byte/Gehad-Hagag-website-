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
      noIndex ? 'noindex, nofollow' : 'index, follow'
    );

    const origin = window.location.origin;
    const cleanUrl = `${origin}${canonicalPath.startsWith('/') ? canonicalPath : `/${canonicalPath}`}`;
    setMetaTag('meta[property="og:url"]', 'property', 'og:url', cleanUrl);

    let canonicalEl = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonicalEl) {
      canonicalEl = document.createElement('link');
      canonicalEl.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalEl);
    }
    canonicalEl.setAttribute('href', cleanUrl);

    // Build Schema.org JSON-LD graph without inventing unavailable metadata
    const graph: any[] = [
      {
        '@type': 'Person',
        '@id': `${origin}/#author`,
        name: 'جهاد حجاج',
        honorificPrefix: 'الكاتب',
        jobTitle: 'كاتب صحفي ومفكر إسلامي',
        url: origin,
      },
    ];

    if (book && book.status === 'published') {
      const bookSchema: Record<string, any> = {
        '@type': 'Book',
        name: book.title,
        author: { '@id': `${origin}/#author` },
        url: cleanUrl,
        inLanguage: 'ar',
      };
      if (book.shortDescription || book.fullDescription) {
        bookSchema.description = book.shortDescription || book.fullDescription;
      }
      if (book.isbn) bookSchema.isbn = book.isbn;
      if (book.pageCount) bookSchema.numberOfPages = book.pageCount;
      if (book.publisher) {
        bookSchema.publisher = { '@type': 'Organization', name: book.publisher };
      }
      if (book.publicationYear) {
        bookSchema.datePublished = String(book.publicationYear);
      }
      if (book.coverUrl) {
        bookSchema.image = book.coverUrl.startsWith('http')
          ? book.coverUrl
          : `${origin}${book.coverUrl}`;
      }
      graph.push(bookSchema);
    }

    if (breadcrumbs.length > 0) {
      graph.push({
        '@type': 'BreadcrumbList',
        itemListElement: breadcrumbs.map((b, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: b.name,
          item: `${origin}${b.path}`,
        })),
      });
    }

    let ldScript = document.getElementById('schema-org-ld') as HTMLScriptElement | null;
    if (!ldScript) {
      ldScript = document.createElement('script');
      ldScript.id = 'schema-org-ld';
      ldScript.type = 'application/ld+json';
      document.head.appendChild(ldScript);
    }
    ldScript.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@graph': graph,
    });
  }, [title, description, canonicalPath, noIndex, book, breadcrumbs]);

  return null;
};
