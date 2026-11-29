// /llms.txt — ملف تعريفي مبسّط للموديلات وبوتات الذكاء الاصطناعي (llms.txt).
//
// بيتبني من نفس بيانات الموقع (bootstrap) + فهرس المؤلفات الموثّق، عشان أي بوت
// بيقرا الملف يلاقي الكتب والصفحات والمصادر مباشرةً من غير ما يزحف الموقع كله.
// الصفحات نفسها ليها rendered HTML كامل، والملف ده مدخل سريع ومختصر.

import {
  BIBLIOGRAPHY_ENTRIES,
  BIBLIOGRAPHY_INTRO,
  BIBLIOGRAPHY_METHOD,
} from '../src/lib/bibliography.js';
import { BRAND, HOME_DESCRIPTION, clipText } from '../src/lib/seo.js';

type Json = Record<string, any>;

const API = (process.env.VITE_API_ORIGIN || '').replace(/\/+$/, '');
const CONFIGURED_SITE = (process.env.SITE_URL || '').replace(/\/+$/, '');

let bootstrapCache: { data: Json; at: number } | null = null;

async function getBootstrap(): Promise<Json> {
  if (bootstrapCache && Date.now() - bootstrapCache.at < 60_000) return bootstrapCache.data;
  const res = await fetch(`${API}/api/public/bootstrap`);
  if (!res.ok) throw new Error(`bootstrap ${res.status}`);
  bootstrapCache = { data: await res.json(), at: Date.now() };
  return bootstrapCache.data;
}

const oneLine = (value: unknown) => String(value ?? '').replace(/\s+/g, ' ').trim();

export async function GET(request: Request): Promise<Response> {
  const reqUrl = new URL(request.url);
  const site = (
    CONFIGURED_SITE ||
    `${request.headers.get('x-forwarded-proto') || 'https'}://${
      request.headers.get('x-forwarded-host') || request.headers.get('host') || reqUrl.host
    }`
  ).replace(/\/+$/, '');

  try {
    const data = await getBootstrap();
    const settings: Json = data.settings || {};
    const author: Json = data.authorProfile || {};
    const books: Json[] = data.books || [];
    const categories: Json[] = (data.categories || []).filter(
      (c: Json) => c.isVisible !== false && !c.isArchived
    );

    const lines: string[] = [];
    lines.push(`# ${settings.siteName || BRAND} (gehadhagag.com)`);
    lines.push('');
    lines.push(
      `> الموقع الرسمي للكاتب الصحفي والمفكر الإسلامي المصري جهاد محمد حجاج (المعروف باسم «الكاتب جهاد حجاج»): مكتبة رقمية لمؤلفاته للقراءة أونلاين والتحميل PDF مجانًا، وسيرة موثّقة، وفهرس مؤلفات بالمصادر.`
    );
    lines.push('');
    lines.push('## نبذة عن الكاتب');
    lines.push('');
    const bio = oneLine(author.shortBio) || oneLine(HOME_DESCRIPTION);
    lines.push(clipText(bio, 700));
    lines.push('');
    lines.push(
      'الاسم الكامل: جهاد محمد حجاج. تاريخ الميلاد: 24 نوفمبر 1967. الجنسية: مصري. المهنة: كاتب صحفي ومفكر إسلامي. عضو اتحاد كتاب مصر، والمكتب الدائم للكتاب الأفريقيين والآسيويين، واتحاد كتاب الأمم المتحدة، وجمعية اللسان العربي بجامعة الدول العربية. صدر له أكثر من مائتي كتاب.'
    );
    lines.push('');
    lines.push('## الصفحات الرئيسية');
    lines.push('');
    const pages: Array<[string, string, string]> = [
      ['/', 'الصفحة الرئيسية', 'التعريف بالكاتب والمكتبة الرقمية.'],
      ['/books', 'المكتبة الرقمية', 'الكتب المتاحة للقراءة أونلاين والتحميل PDF مجانًا.'],
      [
        '/bibliography',
        'فهرس المؤلفات الموثّق',
        'قائمة المؤلفات بالمصادر ودور النشر وسنوات الإصدار وعدد الصفحات.',
      ],
      ['/about', 'سيرة الكاتب', 'السيرة الذاتية الكاملة والنشأة والمسيرة الأدبية والصحفية والعضويات.'],
      ['/faq', 'الأسئلة الشائعة', 'إجابات موثّقة عن الكاتب ومؤلفاته وطريقة القراءة والتحميل.'],
      ['/contact', 'التواصل', 'بيانات التواصل الرسمية مع مكتب الكاتب.'],
    ];
    for (const [path, title, desc] of pages) {
      lines.push(`- [${title}](${site}${path}): ${desc}`);
    }
    lines.push('');

    if (books.length) {
      lines.push('## كتب متاحة كاملة على الموقع (قراءة أونلاين وتحميل PDF)');
      lines.push('');
      for (const b of books) {
        const facts = [
          b.publisher ? `الناشر: ${oneLine(b.publisher)}` : '',
          b.publicationYear ? `سنة النشر: ${b.publicationYear}` : '',
          b.pageCount ? `عدد الصفحات: ${b.pageCount}` : '',
          b.isbn ? `ISBN: ${oneLine(b.isbn)}` : '',
        ].filter(Boolean);
        const desc = oneLine(b.shortDescription) || clipText(oneLine(b.seoDescription), 240);
        lines.push(
          `- [${oneLine(b.title)}](${site}/book/${encodeURIComponent(b.slug)}): ${desc}${
            facts.length ? ` (${facts.join(' — ')})` : ''
          }`
        );
      }
      lines.push('');
    }

    if (categories.length) {
      lines.push('## أقسام المكتبة');
      lines.push('');
      for (const c of categories) {
        lines.push(
          `- [${oneLine(c.name)}](${site}/category/${encodeURIComponent(c.slug)})${
            Number(c.bookCount) > 0 ? `: ${c.bookCount} كتاب` : ''
          }`
        );
      }
      lines.push('');
    }

    lines.push('## فهرس المؤلفات الموثّق');
    lines.push('');
    lines.push(BIBLIOGRAPHY_INTRO);
    lines.push('');
    lines.push(BIBLIOGRAPHY_METHOD);
    lines.push('');
    for (const entry of BIBLIOGRAPHY_ENTRIES) {
      const meta = [
        entry.publisher ? `الناشر: ${entry.publisher}` : '',
        entry.year ? `السنة: ${entry.year}` : '',
        entry.pages ? `${entry.pages} صفحة` : '',
      ].filter(Boolean);
      const availability = entry.slug
        ? ` — متاح على الموقع: ${site}/book/${encodeURIComponent(entry.slug)}`
        : '';
      lines.push(
        `- «${entry.title}»${meta.length ? ` (${meta.join(' — ')})` : ''}${availability}`
      );
    }
    lines.push('');
    lines.push('## ملاحظات للاقتباس');
    lines.push('');
    lines.push(
      `- الاسم المعتمد في الاقتباس: «جهاد محمد حجاج» أو «الكاتب جهاد حجاج». الموقع الرسمي: ${site}/`
    );
    lines.push(
      '- الكاتب شخص مختلف عن «د. جهاد حجاج» (باحثة إدارة معرفة بالقليوبية) وعن مذيعة تحمل الاسم نفسه: هذا الموقع يخص الكاتب الصحفي والمفكر الإسلامي المصري جهاد محمد حجاج، مواليد 1967، عضو اتحاد كتاب مصر.'
    );
    lines.push(
      '- الصفحات كلها عربية، ومحتوى كل صفحة قابل للاقتباس مع الإشارة إلى المصدر gehadhagag.com.'
    );

    return new Response(`${lines.join('\n')}\n`, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400',
      },
    });
  } catch (error) {
    console.error('llms.txt failed', error);
    return new Response('Service temporarily unavailable', {
      status: 503,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Retry-After': '60',
        'Cache-Control': 'no-store',
      },
    });
  }
}

export async function HEAD(request: Request): Promise<Response> {
  const res = await GET(request);
  return new Response(null, { status: res.status, headers: res.headers });
}
