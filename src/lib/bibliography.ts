// فهرس المؤلفات الموثّق للكاتب جهاد محمد حجاج.
//
// كل عنوان هنا مأخوذ من سجل مكتبة عامة أو فهرس كتب أو صفحة ناشر/بائع — مش من
// تخمين. الحقول اللي مش موثّقة بتسيب `null` وما بتتخترعش. بعض العناوين طُبعت
// أكثر من طبعة، فالسنة/الناشر هنا بيرجعوا لأول سجل اتعثر عليه والمصدر مذكور
// جنبه. الصفحة نفسها بتوضّح المنهجية دي للقارئ وللبوتات.

export interface BibliographySource {
  /** اسم الجهة اللي عندها السجل (مكتبة جامعة، فهرس، ناشر...) */
  label: string;
  url: string;
}

export interface BibliographyEntry {
  /** العنوان كما هو مكتوب في السجل */
  title: string;
  /** عنوان فرعي موثّق إن وجد */
  subtitle?: string;
  publisher?: string;
  year?: string;
  pages?: string;
  /** ملاحظة موثّقة (نوع المصدر، سلسلة، طبعة...) */
  note?: string;
  /** slug الكتاب على الموقع لو النسخة الرقمية منشورة فعلاً */
  slug?: string;
  sources: BibliographySource[];
}

export const BIBLIOGRAPHY_INTRO =
  'فهرس مرجعي لمؤلفات الكاتب الصحفي والمفكر الإسلامي المصري جهاد محمد حجاج، جُمع من سجلات المكتبات العامة وفهارس الكتب ودور النشر، وليس من قائمة تخمينية. كل عنوان هنا مذكور في مصدر منشور يمكن الرجوع إليه، والكتب المتاحة للقراءة أو التحميل من الموقع الرسمي معلَّمة بوضوح. الفهرس قيد الاستكمال: ما لا يوجد له سجل منشور لا يُضاف.';

export const BIBLIOGRAPHY_METHOD =
  'المنهجية: لا يُضاف عنوان إلا إذا وُجد له سجل في مكتبة جامعة أو فهرس كتب أو صفحة ناشر أو بائع موثوق. الحقول الناقصة تُترك فارغة بدل تقديرها، والعناوين التي تختلف بين المصادر تُكتب كما وردت في السجل مع ذكر مصدرها. عدد المؤلفات المعلن في سيرة الكاتب «أكثر من مائتي كتاب» أكبر بكثير من هذا الفهرس، لأن معظم الإصدارات لم تُفهرس رقميًا بعد.';

export const BIBLIOGRAPHY_ENTRIES: BibliographyEntry[] = [
  {
    title: 'القدس تاج العرب',
    year: '2000',
    publisher: 'الدار الذهبية للطبع والنشر والتوزيع',
    note: 'أول كتب الكاتب، بحسب سيرته الرسمية وسجل مكتبة جامعة الكويت.',
    sources: [
      { label: 'مكتبة جامعة الكويت', url: 'https://catalog.ku.edu.kw' },
      { label: 'bookslibrary', url: 'https://bookslibrary.com/@Jihad-Hajjaj' },
    ],
  },
  {
    title: 'دهاة العرب',
    year: '2005',
    publisher: 'مؤسسة طيبة',
    sources: [{ label: 'مكتبة كلية العلوم الشرعية — عمان', url: 'https://library.css.edu.om' }],
  },
  {
    title: 'صرخة بغداد',
    year: '2005',
    publisher: 'العلم والإيمان للنشر والتوزيع',
    sources: [{ label: 'مكتبة جامعة الكويت', url: 'https://catalog.ku.edu.kw' }],
  },
  {
    title: 'أرض الأنبياء: مصر في القرآن والسنة',
    year: '2011',
    publisher: 'العلم والإيمان للنشر والتوزيع',
    sources: [{ label: 'مكتبة كلية العلوم الشرعية — عمان', url: 'https://library.css.edu.om' }],
  },
  {
    title: 'المتكلمون في المهد',
    year: '2011',
    publisher: 'دار العلم والإيمان',
    note: 'مصنَّف في سجل المكتبة تحت رقم ديوي 242.',
    sources: [{ label: 'مكتبة وزارة الثقافة العمانية', url: 'https://mcsy.afaqcloud.com' }],
  },
  {
    title: 'النبيات من النساء',
    year: '2011',
    publisher: 'العلم والإيمان للنشر',
    pages: '112',
    sources: [{ label: 'مكتبة طريق العلم', url: 'https://tariq-library.com' }],
  },
  {
    title: 'إسرائيل: حياتهم وتاريخهم',
    note: 'مُفهرس في مكتبة عين الجامعة تحت تصنيف «دوائر العقيدة».',
    sources: [
      { label: 'المكتبة (al-maktabeh)', url: 'https://al-maktabeh.com/book-2600.html' },
      { label: 'مكتبة عين الجامعة', url: 'https://ebook.univeyes.com/151978' },
    ],
  },
  {
    title: 'أسرار التداوي بفاتحة الكتاب والسبع المثاني',
    publisher: 'مكتبة النافذة',
    pages: '366',
    note: 'سجل مطبوع في قاعدة البرهان، ومتاح للبيع على أمازون مصر.',
    sources: [
      { label: 'قاعدة البرهان', url: 'https://www.alborhandqi.com' },
      { label: 'أمازون مصر', url: 'https://www.amazon.eg' },
    ],
  },
  {
    title: 'أوائل وعظماء',
    note: 'نسخة مرفوعة على أرشيف الإنترنت.',
    sources: [{ label: 'Internet Archive', url: 'https://archive.org/details/AAskZad-1167204' }],
  },
  {
    title: 'أبناء سيدنا موسى عليه السلام وأبناء سيدنا هارون عليه السلام',
    year: '2011',
    publisher: 'مؤسسة طيبة',
    pages: '94',
    sources: [{ label: 'فهرس oliye', url: 'https://oliye.net/opac/showcards.php?id=174838' }],
  },
  {
    title: 'رسائل النبي إلى الملوك والأمراء',
    sources: [{ label: 'مكتبة نور', url: 'https://www.noor-book.com' }],
  },
  {
    title: 'النيل: كنز الأجيال',
    note: 'من سلسلة «كنوز الأجيال».',
    sources: [{ label: 'مكتبة نور', url: 'https://www.noor-book.com' }],
  },
  {
    title: 'سلسلة أخصائي: إدارة الفصل وإدارة المدرسة والأخصائي النفسي',
    note: 'سلسلة تعليمية/مهنية ظهرت في فهرس مكتبة نور وصفحة المؤلف على Goodreads.',
    sources: [
      { label: 'مكتبة نور', url: 'https://www.noor-book.com' },
      { label: 'Goodreads', url: 'https://www.goodreads.com/author/show/17093433' },
    ],
  },
  {
    title: '50 آية لقبول التوبة والاستغفار',
    year: '2013',
    publisher: 'دار القيروان للنشر والتوزيع',
    pages: '97',
    note: 'النسخة الرقمية الرسمية متاحة للقراءة والتحميل من الموقع.',
    slug: '50-آية-لقبول-التوبة-والاستغفار',
    sources: [{ label: 'الموقع الرسمي — صفحة الكتاب', url: 'https://gehadhagag.com/book/50-آية-لقبول-التوبة-والاستغفار' }],
  },
];

export const BIBLIOGRAPHY_TITLE = 'فهرس مؤلفات الكاتب جهاد حجاج — قائمة موثّقة بالمصادر';
export const BIBLIOGRAPHY_DESCRIPTION =
  'فهرس موثّق لمؤلفات الكاتب الصحفي والمفكر الإسلامي جهاد محمد حجاج: العناوين ودور النشر وسنوات الإصدار وعدد الصفحات، مع مصدر كل عنوان والكتب المتاحة للقراءة والتحميل PDF من الموقع الرسمي.';
