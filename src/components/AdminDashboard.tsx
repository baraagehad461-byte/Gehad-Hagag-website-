import { assetUrl, backendFetch } from '../lib/backend.ts';
import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BarChart3,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileText,
  FolderTree,
  HelpCircle,
  Home,
  Layers,
  LayoutDashboard,
  Loader2,
  LogOut,
  Mail,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings,
  Shield,
  Trash2,
  Upload,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  AdminUserItem,
  AnalyticsReportData,
  ArticleItem,
  AuthorMilestone,
  AuthorProfileData,
  BookItem,
  CategoryItem,
  HomepageSectionConfig,
  NewsletterSubscriberItem,
  SeriesItem,
  SiteSettingsData,
} from '../types/cms.ts';
import { BrandLogo } from './BrandLogo.tsx';
import { formatArabicDate, formatFileSizeArabic } from '../lib/arabic-utils.ts';

export type AdminTab =
  | 'overview'
  | 'books'
  | 'categories'
  | 'series'
  | 'analytics'
  | 'homepage'
  | 'biography'
  | 'articles'
  | 'newsletter'
  | 'users';

interface AdminDashboardProps {
  currentUser: AdminUserItem | null;
  authLoading: boolean;
  authError: string | null;
  pdfError: string | null;
  authToken: string | null;
  onLoginGoogle: () => Promise<void>;
  onLogout: () => Promise<void>;
  onBackToSite: () => void;
  onPreviewBookPdf: (book: BookItem) => void;
  onRefreshPublicData: () => Promise<void>;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  currentUser,
  authLoading,
  authError,
  pdfError,
  authToken,
  onLoginGoogle,
  onLogout,
  onBackToSite,
  onPreviewBookPdf,
  onRefreshPublicData,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Admin Loaded State
  const [books, setBooks] = useState<BookItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [seriesList, setSeriesList] = useState<SeriesItem[]>([]);
  const [articles, setArticles] = useState<ArticleItem[]>([]);
  const [usersList, setUsersList] = useState<AdminUserItem[]>([]);
  const [invitations, setInvitations] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [subscribers, setSubscribers] = useState<NewsletterSubscriberItem[]>([]);
  const [warnings, setWarnings] = useState<Array<{ id: string; message: string; severity: string }>>([]);
  const [settingsForm, setSettingsForm] = useState<SiteSettingsData | null>(null);
  const [profileForm, setProfileForm] = useState<AuthorProfileData | null>(null);
  const [analyticsReport, setAnalyticsReport] = useState<AnalyticsReportData | null>(null);

  // Analytics filter states
  const [analyticsPeriod, setAnalyticsPeriod] = useState<
    'today' | '7d' | '30d' | '12m' | 'all' | 'custom'
  >('30d');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [selectedBookForStats, setSelectedBookForStats] = useState<BookItem | null>(null);

  // Book Management States
  const [bookSearch, setBookSearch] = useState('');
  const [bookStatusFilter, setBookStatusFilter] = useState<'all' | 'published' | 'draft' | 'archived' | 'trash'>('all');
  const [selectedBookIds, setSelectedBookIds] = useState<number[]>([]);
  const [editingBook, setEditingBook] = useState<Partial<BookItem> | null>(null);
  const [showAdvancedBookFields, setShowAdvancedBookFields] = useState(false);
  const [bookFormDirty, setBookFormDirty] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [savingBook, setSavingBook] = useState(false);

  // Bulk CSV Import States
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [csvPreviewRows, setCsvPreviewRows] = useState<any[]>([]);
  const [csvInvalidRows, setCsvInvalidRows] = useState<string[]>([]);
  const [csvPublishImmediately, setCsvPublishImmediately] = useState(false);

  // Category Form States
  const [editingCategory, setEditingCategory] = useState<Partial<CategoryItem> | null>(
    null
  );
  const [deletingCategory, setDeletingCategory] = useState<CategoryItem | null>(null);
  const [reassignTargetCategoryId, setReassignTargetCategoryId] = useState<string>('');

  // Series Form States
  const [editingSeries, setEditingSeries] = useState<{
    id?: number;
    title: string;
    slug?: string;
    description: string;
    coverUrl?: string | null;
    isVisible: boolean;
    isFeatured: boolean;
    sortOrder: number;
    volumes: Array<{ bookId: number; volumeNumber: number }>;
  } | null>(null);

  // Article Form States
  const [editingArticle, setEditingArticle] = useState<Partial<ArticleItem> | null>(null);

  // User Invitation Form
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'super_admin' | 'admin' | 'editor'>('editor');

  useEffect(() => {
    if (pdfError) setToast({ type: 'error', text: pdfError });
  }, [pdfError]);

  const showNotice = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 4000);
  };

  const apiFetch = async (url: string, options: RequestInit = {}) => {
    const headers: Record<string, string> = {
      ...(options.headers as any),
    };
    if (authToken) {
      headers.Authorization = `Bearer ${authToken}`;
    }
    if (!(options.body instanceof FormData) && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    const res = await backendFetch(url, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'حدث خطأ أثناء تنفيذ الطلب.');
    }
    return data;
  };

  const loadAdminOverview = async () => {
    if (!authToken || !currentUser || currentUser.role === 'visitor') return;
    setLoadingData(true);
    try {
      const data = await apiFetch('/api/admin/overview');
      setBooks(data.books || []);
      setCategories(data.categories || []);
      setSeriesList(data.series || []);
      setArticles(data.articles || []);
      setUsersList(data.users || []);
      setInvitations(data.invitations || []);
      setAuditLogs(data.auditLogs || []);
      setSubscribers(data.newsletterSubscribers || []);
      setWarnings(data.warnings || []);
      if (data.settings) setSettingsForm(data.settings);
      if (data.authorProfile) setProfileForm(data.authorProfile);
      if (data.analytics30d) setAnalyticsReport(data.analytics30d);
    } catch (err: any) {
      showNotice(err.message || 'تعذر تحميل بيانات لوحة التحكم.', 'error');
    } finally {
      setLoadingData(false);
    }
  };

  const loadAnalyticsForPeriod = async (
    period = analyticsPeriod,
    from = customFrom,
    to = customTo
  ) => {
    if (!authToken) return;
    try {
      const query = new URLSearchParams({ period });
      if (period === 'custom') {
        if (from) query.set('from', from);
        if (to) query.set('to', to);
      }
      const data = await apiFetch(`/api/admin/analytics?${query.toString()}`);
      setAnalyticsReport(data);
    } catch (err: any) {
      showNotice(err.message || 'تعذر تحديث التحليلات.', 'error');
    }
  };

  useEffect(() => {
    if (authToken && currentUser && ['super_admin', 'admin', 'editor'].includes(currentUser.role)) {
      loadAdminOverview();
    }
  }, [authToken, currentUser?.uid, currentUser?.role]);

  // Upload File Helper
  const handleFileUpload = async (
    file: File,
    uploadType: 'pdf' | 'cover' | 'archive',
    bookId?: number
  ) => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('uploadType', uploadType);
    if (bookId) formData.append('bookId', String(bookId));
    return apiFetch('/api/admin/upload', {
      method: 'POST',
      body: formData,
    });
  };

  // Start adding new book
  const openNewBookForm = () => {
    setEditingBook({
      title: '',
      subtitle: '',
      slug: '',
      shortDescription: '',
      fullDescription: '',
      publicationYear: new Date().getFullYear(),
      publisher: '',
      pageCount: undefined,
      isbn: '',
      keywords: '',
      seoTitle: '',
      seoDescription: '',
      status: 'draft',
      isFeatured: false,
      featuredPriority: 0,
      allowReading: settingsForm?.defaultAllowReading ?? true,
      allowDownload: settingsForm?.defaultAllowDownload ?? true,
      coverUrl: null,
      pdfFileId: null,
      categoryIds: [],
      seriesAssignments: [],
    });
    setBookFormDirty(false);
    setShowAdvancedBookFields(false);
  };

  const handleSaveBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBook?.title?.trim()) {
      showNotice('يرجى إدخال عنوان الكتاب.', 'error');
      return;
    }
    setSavingBook(true);
    try {
      await apiFetch('/api/admin/books', {
        method: 'POST',
        body: JSON.stringify(editingBook),
      });
      showNotice('تم حفظ بيانات الكتاب بنجاح.');
      setEditingBook(null);
      setBookFormDirty(false);
      await loadAdminOverview();
      await onRefreshPublicData();
    } catch (err: any) {
      showNotice(err.message, 'error');
    } finally {
      setSavingBook(false);
    }
  };

  const handleBookAction = async (
    bookId: number,
    action: 'soft_delete' | 'restore' | 'permanent_delete'
  ) => {
    try {
      await apiFetch(`/api/admin/books/${bookId}/action`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      showNotice(
        action === 'soft_delete'
          ? 'تم نقل الكتاب إلى سلة المحذوفات.'
          : action === 'restore'
          ? 'تم استعادة الكتاب بنجاح.'
          : 'تم حذف الكتاب نهائياً.'
      );
      await loadAdminOverview();
      await onRefreshPublicData();
    } catch (err: any) {
      showNotice(err.message, 'error');
    }
  };

  const handleBulkBookAction = async (
    operation: 'publish' | 'draft' | 'archive' | 'soft_delete' | 'restore'
  ) => {
    if (selectedBookIds.length === 0) return;
    try {
      await apiFetch('/api/admin/books/bulk', {
        method: 'POST',
        body: JSON.stringify({ bookIds: selectedBookIds, operation }),
      });
      showNotice(`تم تطبيق الإجراء على ${selectedBookIds.length} كتاب.`);
      setSelectedBookIds([]);
      await loadAdminOverview();
      await onRefreshPublicData();
    } catch (err: any) {
      showNotice(err.message, 'error');
    }
  };

  // CSV Parser for Bulk Book Import
  const handleCsvFileParse = async (file: File) => {
    const text = await file.text();
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      showNotice('ملف CSV فارغ أو لا يحتوي على صفوف بيانات.', 'error');
      return;
    }

    const parseCsvLine = (line: string) => {
      const cells: string[] = [];
      let current = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          inQuotes = !inQuotes;
        } else if (ch === ',' && !inQuotes) {
          cells.push(current.trim());
          current = '';
        } else {
          current += ch;
        }
      }
      cells.push(current.trim());
      return cells;
    };

    const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase().trim());
    const validRows: any[] = [];
    const invalidMessages: string[] = [];

    const existingTitles = new Set(
      books.map((b) => b.title.trim().toLowerCase())
    );

    for (let idx = 1; idx < lines.length; idx++) {
      const cols = parseCsvLine(lines[idx]);
      const rowObj: Record<string, string> = {};
      headers.forEach((h, i) => {
        rowObj[h] = cols[i] || '';
      });

      const title =
        rowObj['title'] || rowObj['العنوان'] || rowObj['عنوان الكتاب'] || '';
      if (!title) {
        invalidMessages.push(`الصف ${idx + 1}: يفتقد عنوان الكتاب.`);
        continue;
      }
      if (existingTitles.has(title.toLowerCase())) {
        invalidMessages.push(`الصف ${idx + 1}: الكتاب "${title}" موجود مسبقاً (تم تجاهله لمنع التكرار).`);
        continue;
      }

      const categoryName =
        rowObj['category'] || rowObj['القسم'] || rowObj['التصنيف'] || '';
      const matchedCategoryIds: number[] = [];
      if (categoryName) {
        const found = categories.find(
          (c) => c.name.trim() === categoryName.trim()
        );
        if (found) matchedCategoryIds.push(found.id);
      }

      validRows.push({
        title,
        subtitle: rowObj['subtitle'] || rowObj['العنوان الفرعي'] || '',
        shortDescription: rowObj['description'] || rowObj['الوصف'] || '',
        publicationYear:
          parseInt(rowObj['year'] || rowObj['سنة النشر'] || '', 10) || null,
        publisher: rowObj['publisher'] || rowObj['دار النشر'] || '',
        pageCount:
          parseInt(rowObj['pages'] || rowObj['عدد الصفحات'] || '', 10) || null,
        isbn: rowObj['isbn'] || '',
        categoryIds: matchedCategoryIds,
      });
    }

    setCsvPreviewRows(validRows);
    setCsvInvalidRows(invalidMessages);
  };

  const handleConfirmCsvImport = async () => {
    if (csvPreviewRows.length === 0) return;
    try {
      const res = await apiFetch('/api/admin/books/import-csv', {
        method: 'POST',
        body: JSON.stringify({
          rows: csvPreviewRows,
          publishImmediately: csvPublishImmediately,
        }),
      });
      showNotice(`تم استيراد ${res.importedCount} كتاب بنجاح.`);
      setCsvModalOpen(false);
      setCsvPreviewRows([]);
      setCsvInvalidRows([]);
      await loadAdminOverview();
      await onRefreshPublicData();
    } catch (err: any) {
      showNotice(err.message, 'error');
    }
  };

  // Export Analytics Report to Excel-compatible Arabic CSV (UTF-8 BOM)
  const handleExportAnalyticsCsv = () => {
    if (!analyticsReport) return;
    const rows = [
      ['معرف الكتاب', 'عنوان الكتاب', 'مشاهدات الصفحة', 'مرات فتح القارئ', 'مرات التحميل الفعلي'],
      ...analyticsReport.rankedBooks.map((b) => [
        String(b.bookId),
        `"${b.title.replace(/"/g, '""')}"`,
        String(b.views),
        String(b.readerOpens),
        String(b.downloads),
      ]),
    ];
    const csvContent = '\uFEFF' + rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `تقرير-إحصائيات-كتب-جهاد-حجاج-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDownloadBackupJson = async () => {
    try {
      const headers: Record<string, string> = {};
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await backendFetch('/api/admin/backup/export', { headers });
      if (!res.ok) throw new Error('تعذر تحميل النسخة الاحتياطية.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `نسخة-احتياطية-الكاتب-جهاد-حجاج-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showNotice('تم تصدير النسخة الاحتياطية لقاعدة البيانات بنجاح.');
    } catch (err: any) {
      showNotice(err.message, 'error');
    }
  };

  const filteredAdminBooks = useMemo(() => {
    return books.filter((b) => {
      if (bookStatusFilter === 'trash') {
        if (!b.deletedAt) return false;
      } else {
        if (b.deletedAt) return false;
        if (bookStatusFilter !== 'all' && b.status !== bookStatusFilter) return false;
      }
      if (bookSearch.trim()) {
        const q = bookSearch.trim().toLowerCase();
        return (
          b.title.toLowerCase().includes(q) ||
          (b.subtitle || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [books, bookStatusFilter, bookSearch]);

  // ==================== AUTHENTICATION GATE ====================
  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F5F0E6] flex flex-col items-center justify-center p-6 text-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#193D33] mb-3" />
        <p className="text-sm text-[#5C5D57]">جاري التحقق من جلسة الإدارة...</p>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="min-h-screen bg-[#F5F0E6] text-[#262724] flex flex-col justify-center items-center p-4">
        <div className="w-full max-w-md bg-[#FAF7F0] border border-[#DDD5C4] rounded-sm p-8 text-center">
          <div className="flex justify-center mb-6">
            <BrandLogo variant="stacked" onClick={onBackToSite} />
          </div>
          <h1 className="font-editorial text-2xl font-bold mb-2">
            بوابة الإدارة ولوحة التحكم
          </h1>
          <p className="text-xs text-[#5C5D57] leading-relaxed mb-6">
            هذه اللوحة مخصصة لإدارة الموقع الرسمي والمكتبة الرقمية الخاصة بـ الكاتب جهاد{'\u00A0'}حجاج. يرجى تسجيل الدخول بحساب الإدارة المعتمد.
          </p>

          {authError && <p role="alert" className="mb-4 text-sm text-red-800">{authError}</p>}

          <button
            type="button"
            onClick={onLoginGoogle}
            className="w-full py-3 px-4 text-sm font-semibold bg-[#193D33] text-[#F5F0E6] hover:bg-[#122D25] rounded-sm transition-colors flex items-center justify-center gap-2"
          >
            <Shield className="w-4 h-4" />
            <span>تسجيل الدخول الآمن عبر حساب Google</span>
          </button>

          <div className="mt-6 pt-4 border-t border-[#DDD5C4]">
            <button
              type="button"
              onClick={onBackToSite}
              className="text-xs text-[#193D33] hover:underline"
            >
              ← العودة إلى الموقع العام
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (currentUser.role === 'visitor') {
    return (
      <div className="min-h-screen bg-[#F5F0E6] text-[#262724] flex flex-col justify-center items-center p-4">
        <div className="w-full max-w-md bg-[#FAF7F0] border border-[#DDD5C4] rounded-sm p-8 text-center">
          <AlertTriangle className="w-10 h-10 text-amber-700 mx-auto mb-3" />
          <h1 className="font-editorial text-2xl font-bold mb-2">
            الحساب غير مخوّل بصلاحية إدارية
          </h1>
          <p className="text-xs text-[#5C5D57] leading-relaxed mb-6">
            أنت مسجل الدخول بالبريد ({currentUser.email})، ولكن التسجيل الإداري العام مغلق. لا يمكن الوصول إلى لوحة التحكم إلا للحسابات المدعوة من قِبل المدير العام (Super Admin).
          </p>
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={onBackToSite}
              className="px-4 py-2 text-xs font-medium bg-[#193D33] text-[#F5F0E6] rounded-sm"
            >
              العودة للموقع
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="px-4 py-2 text-xs font-medium border border-[#DDD5C4] rounded-sm"
            >
              تسجيل الخروج
            </button>
          </div>
        </div>
      </div>
    );
  }

  const activeBooks = books.filter((b) => !b.deletedAt);
  const publishedCount = activeBooks.filter((b) => b.status === 'published').length;
  const draftCount = activeBooks.filter((b) => b.status === 'draft').length;

  const navItems: Array<{ id: AdminTab; label: string; icon: any; minRole?: 'admin' | 'super_admin' }> = [
    { id: 'overview', label: 'نظرة عامة', icon: LayoutDashboard },
    { id: 'books', label: 'إدارة الكتب والرفع', icon: BookOpen },
    { id: 'categories', label: 'إدارة التصنيفات', icon: FolderTree },
    { id: 'series', label: 'إدارة السلاسل', icon: Layers },
    { id: 'analytics', label: 'الإحصائيات والتقارير', icon: BarChart3 },
    { id: 'homepage', label: 'الرئيسية والإعدادات', icon: Settings },
    { id: 'biography', label: 'السيرة الذاتية للكاتب', icon: FileText },
    { id: 'articles', label: 'الأرشيف الصحفي (خاص)', icon: Archive },
    { id: 'newsletter', label: 'القائمة البريدية', icon: Mail, minRole: 'admin' },
    { id: 'users', label: 'المديرون والنسخ والدليل', icon: Users, minRole: 'super_admin' },
  ];

  return (
    <div className="min-h-screen flex bg-[#F5F0E6] text-[#262724]" dir="rtl">
      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 left-5 z-50 px-5 py-3 rounded-sm shadow-lg text-xs font-medium flex items-center gap-2 ${
            toast.type === 'error'
              ? 'bg-red-900 text-white'
              : 'bg-[#193D33] text-[#F5F0E6] border border-[#B2945D]'
          }`}
        >
          <span>{toast.text}</span>
        </div>
      )}

      {/* Collapsible RTL Sidebar */}
      <aside
        className={`${
          sidebarCollapsed ? 'w-20' : 'w-64'
        } bg-[#193D33] text-[#F5F0E6] flex flex-col justify-between transition-all duration-150 shrink-0 border-l border-[#B2945D]/30`}
      >
        <div>
          <div className="p-4 border-b border-[#B2945D]/25 flex items-center justify-between">
            {!sidebarCollapsed && (
              <div>
                <div className="text-[11px] text-[#D4BE94]">لوحة الإدارة</div>
                <div className="font-editorial text-lg font-bold whitespace-nowrap">
                  الكاتب جهاد{'\u00A0'}حجاج
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label={sidebarCollapsed ? 'توسيع القائمة الجانبية' : 'طي القائمة الجانبية'}
              className="p-1.5 rounded-sm bg-[#122D25] text-[#D4BE94] hover:text-white"
            >
              <ArrowRight
                className={`w-4 h-4 transition-transform ${
                  sidebarCollapsed ? 'rotate-180' : ''
                }`}
              />
            </button>
          </div>

          <nav className="p-2 space-y-1">
            {navItems.filter((item) => !item.minRole || currentUser.role === 'super_admin' || currentUser.role === item.minRole).map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-sm text-xs font-medium transition-colors ${
                    isActive
                      ? 'bg-[#B2945D] text-[#193D33] font-semibold'
                      : 'text-[#F5F0E6]/85 hover:bg-[#122D25]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {!sidebarCollapsed && (
                    <span className="whitespace-nowrap truncate">{item.label}</span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-3 border-t border-[#B2945D]/25 space-y-2 text-xs">
          <button
            type="button"
            onClick={onBackToSite}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-sm bg-[#122D25] text-[#D4BE94] hover:text-white"
          >
            <Home className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span>معاينة الموقع العام</span>}
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-sm hover:bg-red-950/50 text-red-200"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span>تسجيل الخروج</span>}
          </button>
        </div>
      </aside>

      {/* Main Workspace Viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Operational Header */}
        <header className="bg-[#FAF7F0] border-b border-[#DDD5C4] px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-xs text-[#5C5D57]">لوحة التحكم /</span>
            <h1 className="font-editorial text-2xl font-bold text-[#262724]">
              {navItems.find((n) => n.id === activeTab)?.label}
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-xs text-[#5C5D57]">
              <span>المدير الحالي: </span>
              <strong className="text-[#262724]">{currentUser.email}</strong>
              <span className="mr-1.5 text-[#193D33]">
                (
                {currentUser.role === 'super_admin'
                  ? 'مدير عام'
                  : currentUser.role === 'admin'
                  ? 'مدير'
                  : 'محرر'}
                )
              </span>
            </div>

            <button
              type="button"
              onClick={loadAdminOverview}
              disabled={loadingData}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[#DDD5C4] bg-white hover:border-[#193D33] rounded-sm"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
              <span>تحديث البيانات</span>
            </button>
          </div>
        </header>

        {/* Main Content Body */}
        <main className="flex-1 p-6 overflow-y-auto space-y-6">
          {/* ==================== TAB 1: OVERVIEW ==================== */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Quick Action Banner */}
              <div className="bg-[#FAF7F0] border border-[#DDD5C4] p-5 rounded-sm flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-editorial text-2xl font-bold">
                    مرحباً بك في منصة إدارة موقع الكاتب جهاد{'\u00A0'}حجاج
                  </h2>
                  <p className="text-xs text-[#5C5D57] mt-1">
                    جميع البيانات محفوظة بشكل دائم في قاعدة بيانات PostgreSQL السحابية ولن تتأثر بتحديثات الواجهة.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('books');
                      openNewBookForm();
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#193D33] text-[#F5F0E6] rounded-sm"
                  >
                    <Plus className="w-4 h-4" />
                    <span>إضافة كتاب جديد</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('books');
                      setCsvModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-[#DDD5C4] bg-white rounded-sm"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    <span>استيراد كتب (CSV)</span>
                  </button>
                </div>
              </div>

              {/* Real Statistics Grid (8 Metrics) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 tabular-nums">
                {[
                  { label: 'كتب منشورة', val: publishedCount },
                  { label: 'مسودات', val: draftCount },
                  { label: 'الأقسام', val: categories.length },
                  { label: 'السلاسل', val: seriesList.length },
                  {
                    label: 'زوار (٣٠ يوماً)',
                    val: analyticsReport?.summary.uniqueVisitors ?? 0,
                  },
                  {
                    label: 'مشاهدات الصفحات',
                    val: analyticsReport?.summary.pageViews ?? 0,
                  },
                  {
                    label: 'مرات فتح القارئ',
                    val: analyticsReport?.summary.readerOpens ?? 0,
                  },
                  {
                    label: 'مرات التحميل',
                    val: analyticsReport?.summary.downloadClicks ?? 0,
                  },
                ].map((stat, idx) => (
                  <div
                    key={idx}
                    className="bg-[#FAF7F0] border border-[#DDD5C4] p-4 rounded-sm"
                  >
                    <div className="text-[11px] text-[#5C5D57]">{stat.label}</div>
                    <div className="text-2xl font-bold text-[#193D33] mt-1">
                      {stat.val}
                    </div>
                  </div>
                ))}
              </div>

              {/* Content Warnings */}
              {warnings.length > 0 && (
                <div className="bg-amber-950/5 border border-amber-700/30 p-4 rounded-sm space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
                    <AlertTriangle className="w-4 h-4" />
                    <span>تنبيهات مراجعة المحتوى</span>
                  </div>
                  <ul className="text-xs text-[#262724] space-y-1 list-disc list-inside">
                    {warnings.map((w) => (
                      <li key={w.id}>{w.message}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Recent Books & Audit Logs */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-[#FAF7F0] border border-[#DDD5C4] p-5 rounded-sm">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="font-editorial text-xl font-bold">
                      أحدث المؤلفات المضافة
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('books')}
                      className="text-xs text-[#193D33] hover:underline"
                    >
                      إدارة الكل
                    </button>
                  </div>
                  {activeBooks.length === 0 ? (
                    <p className="text-xs text-[#5C5D57] py-6 text-center">
                      لا توجد كتب مضافة حتى الآن. اضغط على «إضافة كتاب جديد» للبدء.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#DDD5C4]">
                      {activeBooks.slice(0, 5).map((b) => (
                        <div
                          key={b.id}
                          className="py-2.5 flex items-center justify-between text-xs"
                        >
                          <div>
                            <div className="font-semibold">{b.title}</div>
                            <div className="text-[#5C5D57]">
                              الحالة:{' '}
                              {b.status === 'published'
                                ? 'منشور'
                                : b.status === 'draft'
                                ? 'مسودة'
                                : 'مؤرشف'}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingBook(b);
                              setActiveTab('books');
                            }}
                            className="text-[#193D33] hover:underline"
                          >
                            تعديل
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-[#FAF7F0] border border-[#DDD5C4] p-5 rounded-sm">
                  <h3 className="font-editorial text-xl font-bold mb-4">
                    أحدث النشاطات الإدارية (سجل التدقيق)
                  </h3>
                  {auditLogs.length === 0 ? (
                    <p className="text-xs text-[#5C5D57] py-6 text-center">
                      لا توجد عمليات مسجلة بعد.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#DDD5C4] max-h-64 overflow-y-auto">
                      {auditLogs.slice(0, 8).map((log) => (
                        <div key={log.id} className="py-2 text-xs flex justify-between gap-2">
                          <div>
                            <span className="font-semibold">{log.action}</span>
                            {log.details && (
                              <span className="text-[#5C5D57] mr-1.5">
                                — {log.details}
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-[#5C5D57] whitespace-nowrap tabular-nums">
                            {formatArabicDate(log.createdAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ==================== TAB 2: BOOK MANAGEMENT & UPLOADS ==================== */}
          {activeTab === 'books' && (
            <div className="space-y-6">
              {editingBook ? (
                <form
                  onSubmit={handleSaveBook}
                  className="bg-[#FAF7F0] border border-[#DDD5C4] p-6 rounded-sm space-y-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#DDD5C4]">
                    <div>
                      <h2 className="font-editorial text-2xl font-bold">
                        {editingBook.id ? `تعديل كتاب: ${editingBook.title}` : 'إضافة كتاب جديد'}
                      </h2>
                      {bookFormDirty && (
                        <p className="text-xs text-amber-800 mt-0.5">
                          لديك تعديلات غير محفوظة في النموذج.
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingBook(null);
                          setBookFormDirty(false);
                        }}
                        className="px-4 py-2 text-xs border border-[#DDD5C4] bg-white rounded-sm"
                      >
                        إلغاء والعودة للقائمة
                      </button>
                      <button
                        type="submit"
                        disabled={savingBook}
                        className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold bg-[#193D33] text-[#F5F0E6] rounded-sm"
                      >
                        <Save className="w-4 h-4" />
                        <span>{savingBook ? 'جاري الحفظ...' : 'حفظ بيانات الكتاب'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Primary Fast Fields */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                    <div className="md:col-span-8 space-y-4">
                      <div>
                        <label className="block text-xs font-semibold mb-1">
                          عنوان الكتاب *
                        </label>
                        <input
                          type="text"
                          required
                          value={editingBook.title || ''}
                          onChange={(e) => {
                            setEditingBook({ ...editingBook, title: e.target.value });
                            setBookFormDirty(true);
                          }}
                          placeholder="أدخل العنوان الرسمي للكتاب..."
                          className="w-full px-3 py-2 text-sm bg-white border border-[#DDD5C4] rounded-sm"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold mb-1">
                          وصف مختصر (يظهر في البطاقات ومقدمة الكتاب)
                        </label>
                        <textarea
                          rows={2}
                          value={editingBook.shortDescription || ''}
                          onChange={(e) => {
                            setEditingBook({
                              ...editingBook,
                              shortDescription: e.target.value,
                            });
                            setBookFormDirty(true);
                          }}
                          className="w-full px-3 py-2 text-sm bg-white border border-[#DDD5C4] rounded-sm"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold mb-1">
                          الوصف التفصيلي الكامل للكتاب
                        </label>
                        <textarea
                          rows={5}
                          value={editingBook.fullDescription || ''}
                          onChange={(e) => {
                            setEditingBook({
                              ...editingBook,
                              fullDescription: e.target.value,
                            });
                            setBookFormDirty(true);
                          }}
                          className="w-full px-3 py-2 text-sm bg-white border border-[#DDD5C4] rounded-sm"
                        />
                      </div>

                      {/* Categories Multi-Select */}
                      <div>
                        <label className="block text-xs font-semibold mb-2">
                          أقسام وتصنيفات الكتاب (يمكن اختيار أكثر من قسم)
                        </label>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-3 bg-white border border-[#DDD5C4] rounded-sm">
                          {categories.map((cat) => {
                            const checked = (editingBook.categoryIds || []).includes(cat.id);
                            return (
                              <label
                                key={cat.id}
                                className="flex items-center gap-2 text-xs cursor-pointer"
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) => {
                                    const current = editingBook.categoryIds || [];
                                    const next = e.target.checked
                                      ? [...current, cat.id]
                                      : current.filter((id) => id !== cat.id);
                                    setEditingBook({ ...editingBook, categoryIds: next });
                                    setBookFormDirty(true);
                                  }}
                                />
                                <span>{cat.name}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>

                      {/* Series Assignment */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-3 bg-white border border-[#DDD5C4] rounded-sm">
                        <div>
                          <label className="block text-xs font-semibold mb-1">
                            إدراج ضمن سلسلة (اختياري)
                          </label>
                          <select
                            value={editingBook.seriesAssignments?.[0]?.seriesId || ''}
                            onChange={(e) => {
                              const sId = Number(e.target.value);
                              setEditingBook({
                                ...editingBook,
                                seriesAssignments: sId
                                  ? [
                                      {
                                        seriesId: sId,
                                        volumeNumber:
                                          editingBook.seriesAssignments?.[0]?.volumeNumber || 1,
                                      },
                                    ]
                                  : [],
                              });
                              setBookFormDirty(true);
                            }}
                            className="w-full px-3 py-2 text-xs bg-[#FAF7F0] border border-[#DDD5C4] rounded-sm"
                          >
                            <option value="">— كتاب مستقل (خارج السلاسل) —</option>
                            {seriesList.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.title}
                              </option>
                            ))}
                          </select>
                        </div>

                        {editingBook.seriesAssignments &&
                          editingBook.seriesAssignments.length > 0 && (
                            <div>
                              <label className="block text-xs font-semibold mb-1">
                                رقم الجزء / المجلد في السلسلة
                              </label>
                              <input
                                type="number"
                                min={1}
                                value={editingBook.seriesAssignments[0].volumeNumber}
                                onChange={(e) => {
                                  setEditingBook({
                                    ...editingBook,
                                    seriesAssignments: [
                                      {
                                        seriesId: editingBook.seriesAssignments![0].seriesId,
                                        volumeNumber: Number(e.target.value || 1),
                                      },
                                    ],
                                  });
                                  setBookFormDirty(true);
                                }}
                                className="w-full px-3 py-2 text-xs bg-[#FAF7F0] border border-[#DDD5C4] rounded-sm tabular-nums"
                              />
                            </div>
                          )}
                      </div>
                    </div>

                    {/* Right Column: Uploads, Permissions & Status */}
                    <div className="md:col-span-4 space-y-4">
                      {/* Publication Status & Permissions */}
                      <div className="p-4 bg-white border border-[#DDD5C4] rounded-sm space-y-3">
                        <div>
                          <label className="block text-xs font-semibold mb-1">
                            حالة النشر
                          </label>
                          <select
                            value={editingBook.status || 'draft'}
                            onChange={(e) => {
                              setEditingBook({
                                ...editingBook,
                                status: e.target.value as any,
                              });
                              setBookFormDirty(true);
                            }}
                            className="w-full px-3 py-2 text-xs bg-[#FAF7F0] border border-[#DDD5C4] rounded-sm font-semibold"
                          >
                            <option value="draft">مسودة خاصة (غير منشور)</option>
                            <option value="published">منشور للجمهور في المكتبة</option>
                            <option value="archived">مؤرشف (مخفي عن المكتبة)</option>
                          </select>
                        </div>

                        <label className="flex items-center gap-2 text-xs cursor-pointer pt-1">
                          <input
                            type="checkbox"
                            checked={Boolean(editingBook.allowReading)}
                            onChange={(e) => {
                              setEditingBook({
                                ...editingBook,
                                allowReading: e.target.checked,
                              });
                              setBookFormDirty(true);
                            }}
                          />
                          <span>إتاحة القراءة الإلكترونية المباشرة (PDF)</span>
                        </label>

                        <label className="flex items-center gap-2 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(editingBook.allowDownload)}
                            onChange={(e) => {
                              setEditingBook({
                                ...editingBook,
                                allowDownload: e.target.checked,
                              });
                              setBookFormDirty(true);
                            }}
                          />
                          <span>السماح بتحميل ملف الـ PDF للزوار</span>
                        </label>

                        <label className="flex items-center gap-2 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(editingBook.isFeatured)}
                            onChange={(e) => {
                              setEditingBook({
                                ...editingBook,
                                isFeatured: e.target.checked,
                              });
                              setBookFormDirty(true);
                            }}
                          />
                          <span>تمييز الكتاب في الصفحة الرئيسية (مؤلفات مختارة)</span>
                        </label>
                      </div>

                      {/* Cover Image Upload */}
                      <div className="p-4 bg-white border border-[#DDD5C4] rounded-sm space-y-3">
                        <div className="text-xs font-semibold">صورة غلاف الكتاب</div>
                        {editingBook.coverUrl && (
                          <div className="aspect-[3/4] w-32 mx-auto border border-[#DDD5C4] overflow-hidden rounded-sm">
                            <img
                              src={assetUrl(editingBook.coverUrl)}
                              alt="معاينة الغلاف"
                              className="w-full h-full object-cover"
                            />
                          </div>
                        )}
                        <label className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium bg-[#FAF7F0] border border-[#DDD5C4] hover:border-[#193D33] rounded-sm cursor-pointer">
                          <Upload className="w-3.5 h-3.5" />
                          <span>
                            {uploadingCover
                              ? 'جاري رفع الغلاف...'
                              : editingBook.coverUrl
                              ? 'استبدال صورة الغلاف'
                              : 'رفع صورة الغلاف (JPG/PNG)'}
                          </span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="hidden"
                            disabled={uploadingCover}
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              setUploadingCover(true);
                              try {
                                const res = await handleFileUpload(
                                  file,
                                  'cover',
                                  editingBook.id
                                );
                                setEditingBook({
                                  ...editingBook,
                                  coverUrl: res.publicUrl,
                                });
                                setBookFormDirty(true);
                                showNotice('تم رفع صورة الغلاف بنجاح.');
                              } catch (err: any) {
                                showNotice(err.message, 'error');
                              } finally {
                                setUploadingCover(false);
                              }
                            }}
                          />
                        </label>
                      </div>

                      {/* PDF File Upload & Replacement */}
                      <div className="p-4 bg-white border border-[#DDD5C4] rounded-sm space-y-3">
                        <div className="text-xs font-semibold">ملف الكتاب الرقمي (PDF)</div>
                        {editingBook.pdfFileId ? (
                          <div className="p-2.5 bg-emerald-950/10 border border-emerald-800/30 rounded-sm text-xs space-y-1">
                            <div className="font-semibold text-emerald-900">
                              ✓ يوجد ملف PDF مرفق
                            </div>
                            {editingBook.pdfFile && (
                              <div className="text-[11px] text-[#5C5D57] truncate">
                                {editingBook.pdfFile.originalName} (
                                {formatFileSizeArabic(editingBook.pdfFile.sizeBytes)})
                              </div>
                            )}
                          </div>
                        ) : (
                          <p className="text-[11px] text-[#5C5D57]">
                            لم يُرفق ملف PDF بعد (يمكن حفظ الكتاب كبطاقة تعريفية أو رفع الملف الآن).
                          </p>
                        )}

                        <label className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium bg-[#193D33] text-[#F5F0E6] hover:bg-[#122D25] rounded-sm cursor-pointer">
                          <Upload className="w-3.5 h-3.5" />
                          <span>
                            {uploadingPdf
                              ? 'جاري رفع ملف الـ PDF...'
                              : editingBook.pdfFileId
                              ? 'استبدال ملف الـ PDF بدون تكرار الكتاب'
                              : 'رفع ملف الكتاب (PDF)'}
                          </span>
                          <input
                            type="file"
                            accept="application/pdf"
                            className="hidden"
                            disabled={uploadingPdf}
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              setUploadingPdf(true);
                              try {
                                const res = await handleFileUpload(
                                  file,
                                  'pdf',
                                  editingBook.id
                                );
                                setEditingBook({
                                  ...editingBook,
                                  pdfFileId: res.file.id,
                                  pdfFile: res.file,
                                });
                                setBookFormDirty(true);
                                showNotice('تم رفع ملف الـ PDF بنجاح.');
                              } catch (err: any) {
                                showNotice(err.message, 'error');
                              } finally {
                                setUploadingPdf(false);
                              }
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  </div>

                  {/* Expandable Advanced Publishing & SEO Options */}
                  <div className="pt-4 border-t border-[#DDD5C4]">
                    <button
                      type="button"
                      onClick={() => setShowAdvancedBookFields((v) => !v)}
                      className="inline-flex items-center gap-2 text-xs font-semibold text-[#193D33]"
                    >
                      {showAdvancedBookFields ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                      <span>
                        خيارات النشر المتقدمة وتحسين محركات البحث (العنوان الفرعي، سنة النشر، دار النشر، ISBN، SEO)
                      </span>
                    </button>

                    {showAdvancedBookFields && (
                      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 p-4 bg-white border border-[#DDD5C4] rounded-sm">
                        <div>
                          <label className="block text-xs font-medium mb-1">
                            العنوان الفرعي
                          </label>
                          <input
                            type="text"
                            value={editingBook.subtitle || ''}
                            onChange={(e) =>
                              setEditingBook({ ...editingBook, subtitle: e.target.value })
                            }
                            className="w-full px-3 py-2 text-xs bg-[#FAF7F0] border border-[#DDD5C4] rounded-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">
                            سنة النشر
                          </label>
                          <input
                            type="number"
                            value={editingBook.publicationYear || ''}
                            onChange={(e) =>
                              setEditingBook({
                                ...editingBook,
                                publicationYear: e.target.value
                                  ? Number(e.target.value)
                                  : null,
                              })
                            }
                            className="w-full px-3 py-2 text-xs bg-[#FAF7F0] border border-[#DDD5C4] rounded-sm tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">
                            دار النشر
                          </label>
                          <input
                            type="text"
                            value={editingBook.publisher || ''}
                            onChange={(e) =>
                              setEditingBook({ ...editingBook, publisher: e.target.value })
                            }
                            className="w-full px-3 py-2 text-xs bg-[#FAF7F0] border border-[#DDD5C4] rounded-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">
                            عدد الصفحات
                          </label>
                          <input
                            type="number"
                            value={editingBook.pageCount || ''}
                            onChange={(e) =>
                              setEditingBook({
                                ...editingBook,
                                pageCount: e.target.value ? Number(e.target.value) : null,
                              })
                            }
                            className="w-full px-3 py-2 text-xs bg-[#FAF7F0] border border-[#DDD5C4] rounded-sm tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">
                            الترقيم الدولي (ISBN)
                          </label>
                          <input
                            type="text"
                            value={editingBook.isbn || ''}
                            onChange={(e) =>
                              setEditingBook({ ...editingBook, isbn: e.target.value })
                            }
                            className="w-full px-3 py-2 text-xs bg-[#FAF7F0] border border-[#DDD5C4] rounded-sm font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">
                            أولوية التمييز (رقم أعلى = يظهر أولاً)
                          </label>
                          <input
                            type="number"
                            value={editingBook.featuredPriority ?? 0}
                            onChange={(e) =>
                              setEditingBook({
                                ...editingBook,
                                featuredPriority: Number(e.target.value || 0),
                              })
                            }
                            className="w-full px-3 py-2 text-xs bg-[#FAF7F0] border border-[#DDD5C4] rounded-sm tabular-nums"
                          />
                        </div>
                        <div className="sm:col-span-2 lg:col-span-3">
                          <label className="block text-xs font-medium mb-1">
                            الكلمات المفتاحية للبحث (مفصولة بفواصل)
                          </label>
                          <input
                            type="text"
                            value={editingBook.keywords || ''}
                            onChange={(e) =>
                              setEditingBook({ ...editingBook, keywords: e.target.value })
                            }
                            className="w-full px-3 py-2 text-xs bg-[#FAF7F0] border border-[#DDD5C4] rounded-sm"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </form>
              ) : (
                <>
                  {/* Books Management Toolbar */}
                  <div className="bg-[#FAF7F0] border border-[#DDD5C4] p-4 rounded-sm flex flex-wrap items-center justify-between gap-4">
                    <div className="flex flex-wrap items-center gap-3 flex-1">
                      <div className="relative w-64">
                        <Search className="w-4 h-4 text-[#5C5D57] absolute right-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={bookSearch}
                          onChange={(e) => setBookSearch(e.target.value)}
                          placeholder="ابحث في جدول الكتب..."
                          className="w-full pr-9 pl-3 py-2 text-xs bg-white border border-[#DDD5C4] rounded-sm"
                        />
                      </div>

                      <div className="flex items-center gap-1 bg-[#EFE9DC] p-1 rounded-sm text-xs">
                        {[
                          { id: 'all', label: 'الكل' },
                          { id: 'published', label: 'منشور' },
                          { id: 'draft', label: 'مسودة' },
                          { id: 'archived', label: 'مؤرشف' },
                          { id: 'trash', label: 'سلة المحذوفات' },
                        ].map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => setBookStatusFilter(st.id as any)}
                            className={`px-3 py-1 rounded-sm transition-colors ${
                              bookStatusFilter === st.id
                                ? 'bg-[#193D33] text-[#F5F0E6] font-semibold'
                                : 'text-[#262724]'
                            }`}
                          >
                            {st.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setCsvModalOpen(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs border border-[#DDD5C4] bg-white rounded-sm"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        <span>استيراد CSV</span>
                      </button>
                      <button
                        type="button"
                        onClick={openNewBookForm}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#193D33] text-[#F5F0E6] rounded-sm"
                      >
                        <Plus className="w-4 h-4" />
                        <span>إضافة كتاب جديد</span>
                      </button>
                    </div>
                  </div>

                  {/* Bulk Selection Bar */}
                  {selectedBookIds.length > 0 && (
                    <div className="bg-[#193D33] text-[#F5F0E6] px-4 py-2.5 rounded-sm flex flex-wrap items-center justify-between gap-3 text-xs">
                      <span>تم تحديد {selectedBookIds.length} كتاب</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleBulkBookAction('publish')}
                          className="px-3 py-1 bg-[#B2945D] text-[#193D33] font-semibold rounded-sm"
                        >
                          نشر المحدد
                        </button>
                        <button
                          type="button"
                          onClick={() => handleBulkBookAction('draft')}
                          className="px-3 py-1 bg-[#122D25] rounded-sm"
                        >
                          تحويل لمسودة
                        </button>
                        <button
                          type="button"
                          onClick={() => handleBulkBookAction('soft_delete')}
                          className="px-3 py-1 bg-red-900 text-white rounded-sm"
                        >
                          نقل للمحذوفات
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Books Data Table */}
                  <div className="bg-[#FAF7F0] border border-[#DDD5C4] rounded-sm overflow-x-auto">
                    <table className="w-full text-right text-xs">
                      <thead className="bg-[#EFE9DC] border-b border-[#DDD5C4] text-[#262724]">
                        <tr>
                          <th className="p-3 w-10">
                            <input
                              type="checkbox"
                              checked={
                                filteredAdminBooks.length > 0 &&
                                selectedBookIds.length === filteredAdminBooks.length
                              }
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedBookIds(filteredAdminBooks.map((b) => b.id));
                                } else {
                                  setSelectedBookIds([]);
                                }
                              }}
                            />
                          </th>
                          <th className="p-3">الكتاب</th>
                          <th className="p-3">الحالة</th>
                          <th className="p-3">ملف PDF</th>
                          <th className="p-3">الصلاحيات</th>
                          <th className="p-3">الإحصائيات</th>
                          <th className="p-3">الإجراءات</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#DDD5C4]">
                        {filteredAdminBooks.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="p-8 text-center text-[#5C5D57]">
                              لا توجد كتب في هذا العرض حالياً.
                            </td>
                          </tr>
                        ) : (
                          filteredAdminBooks.map((book) => (
                            <tr key={book.id} className="hover:bg-[#EFE9DC]/40">
                              <td className="p-3">
                                <input
                                  type="checkbox"
                                  checked={selectedBookIds.includes(book.id)}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setSelectedBookIds([...selectedBookIds, book.id]);
                                    } else {
                                      setSelectedBookIds(
                                        selectedBookIds.filter((id) => id !== book.id)
                                      );
                                    }
                                  }}
                                />
                              </td>
                              <td className="p-3">
                                <div className="font-semibold text-sm text-[#262724]">
                                  {book.title}
                                </div>
                                {book.subtitle && (
                                  <div className="text-[11px] text-[#5C5D57]">
                                    {book.subtitle}
                                  </div>
                                )}
                              </td>
                              <td className="p-3">
                                {book.deletedAt ? (
                                  <span className="text-red-800 font-semibold">محذوف مؤقتاً</span>
                                ) : book.status === 'published' ? (
                                  <span className="text-emerald-800 font-semibold">منشور</span>
                                ) : book.status === 'draft' ? (
                                  <span className="text-amber-800 font-semibold">مسودة</span>
                                ) : (
                                  <span className="text-[#5C5D57]">مؤرشف</span>
                                )}
                              </td>
                              <td className="p-3">
                                {book.pdfFileId ? (
                                  <button
                                    type="button"
                                    onClick={() => onPreviewBookPdf(book)}
                                    className="inline-flex items-center gap-1 text-[#193D33] hover:underline font-medium"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                    <span>معاينة القارئ</span>
                                  </button>
                                ) : (
                                  <span className="text-[#5C5D57]">بدون PDF</span>
                                )}
                              </td>
                              <td className="p-3 text-[11px] text-[#5C5D57]">
                                {book.allowReading ? 'قراءة ✓' : 'قراءة ✗'} ·{' '}
                                {book.allowDownload ? 'تحميل ✓' : 'تحميل ✗'}
                              </td>
                              <td className="p-3 tabular-nums text-[11px]">
                                {book.viewCount} مشاهدة · {book.readerOpenCount} قارئ ·{' '}
                                {book.downloadCount} تحميل
                              </td>
                              <td className="p-3">
                                <div className="flex items-center gap-2">
                                  {!book.deletedAt ? (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => setEditingBook(book)}
                                        className="px-2.5 py-1 bg-[#193D33] text-[#F5F0E6] rounded-sm"
                                      >
                                        تعديل
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleBookAction(book.id, 'soft_delete')
                                        }
                                        className="p-1 text-red-700 hover:bg-red-100 rounded-sm"
                                        title="نقل إلى سلة المحذوفات"
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    </>
                                  ) : (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => handleBookAction(book.id, 'restore')}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-800 text-white rounded-sm"
                                      >
                                        <RotateCcw className="w-3.5 h-3.5" />
                                        <span>استعادة</span>
                                      </button>
                                      {currentUser.role === 'super_admin' && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleBookAction(book.id, 'permanent_delete')
                                          }
                                          className="px-2.5 py-1 bg-red-900 text-white rounded-sm"
                                        >
                                          حذف نهائي
                                        </button>
                                      )}
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {/* CSV Bulk Import Modal */}
              {csvModalOpen && (
                <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
                  <div className="bg-[#FAF7F0] border border-[#DDD5C4] rounded-sm max-w-2xl w-full p-6 space-y-4">
                    <h3 className="font-editorial text-2xl font-bold">
                      استيراد مجموعة كتب عبر ملف CSV
                    </h3>
                    <p className="text-xs text-[#5C5D57] leading-relaxed">
                      يمكنك رفع ملف CSV يحتوي على الأعمدة: <code>title, subtitle, description, year, publisher, pages, isbn, category</code>. يتم حفظ الكتب المستوردة كمسودات افتراضياً لتتمكن من إرفاق الأغلفة وملفات الـ PDF لها بأمان.
                    </p>

                    <input
                      type="file"
                      accept=".csv,text/csv"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleCsvFileParse(f);
                      }}
                      className="block w-full text-xs p-2 bg-white border border-[#DDD5C4] rounded-sm"
                    />

                    {csvInvalidRows.length > 0 && (
                      <div className="p-3 bg-amber-950/10 border border-amber-700/30 rounded-sm text-xs max-h-32 overflow-y-auto">
                        <div className="font-semibold mb-1">تنبيهات فحص الصفوف:</div>
                        {csvInvalidRows.map((msg, i) => (
                          <div key={i}>{msg}</div>
                        ))}
                      </div>
                    )}

                    {csvPreviewRows.length > 0 && (
                      <div className="space-y-2">
                        <div className="text-xs font-semibold text-emerald-900">
                          تم التحقق من {csvPreviewRows.length} كتاب جاهز للاستيراد:
                        </div>
                        <div className="max-h-40 overflow-y-auto border border-[#DDD5C4] bg-white p-2 text-xs divide-y divide-[#DDD5C4]">
                          {csvPreviewRows.map((r, i) => (
                            <div key={i} className="py-1 flex justify-between">
                              <span className="font-medium">{r.title}</span>
                              <span className="text-[#5C5D57]">{r.publicationYear || ''}</span>
                            </div>
                          ))}
                        </div>
                        <label className="flex items-center gap-2 text-xs cursor-pointer pt-2">
                          <input
                            type="checkbox"
                            checked={csvPublishImmediately}
                            onChange={(e) => setCsvPublishImmediately(e.target.checked)}
                          />
                          <span>نشر الكتب المستوردة للجمهور فوراً (بدلاً من حفظها كمسودات)</span>
                        </label>
                      </div>
                    )}

                    <div className="flex justify-end gap-2 pt-4 border-t border-[#DDD5C4]">
                      <button
                        type="button"
                        onClick={() => {
                          setCsvModalOpen(false);
                          setCsvPreviewRows([]);
                          setCsvInvalidRows([]);
                        }}
                        className="px-4 py-2 text-xs border border-[#DDD5C4] bg-white rounded-sm"
                      >
                        إلغاء
                      </button>
                      <button
                        type="button"
                        disabled={csvPreviewRows.length === 0}
                        onClick={handleConfirmCsvImport}
                        className="px-5 py-2 text-xs font-semibold bg-[#193D33] text-[#F5F0E6] rounded-sm disabled:opacity-40"
                      >
                        تأكيد استيراد الكتب
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ==================== TAB 3: CATEGORIES MANAGEMENT ==================== */}
          {activeTab === 'categories' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 bg-[#FAF7F0] border border-[#DDD5C4] p-5 rounded-sm h-fit">
                <h2 className="font-editorial text-2xl font-bold mb-4">
                  {editingCategory?.id ? 'تعديل التصنيف' : 'إضافة تصنيف جديد'}
                </h2>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!editingCategory?.name?.trim()) return;
                    try {
                      await apiFetch('/api/admin/categories', {
                        method: 'POST',
                        body: JSON.stringify(editingCategory),
                      });
                      showNotice('تم حفظ التصنيف بنجاح.');
                      setEditingCategory(null);
                      await loadAdminOverview();
                      await onRefreshPublicData();
                    } catch (err: any) {
                      showNotice(err.message, 'error');
                    }
                  }}
                  className="space-y-4"
                >
                  <div>
                    <label className="block text-xs font-semibold mb-1">اسم القسم *</label>
                    <input
                      type="text"
                      required
                      value={editingCategory?.name || ''}
                      onChange={(e) =>
                        setEditingCategory({ ...editingCategory, name: e.target.value })
                      }
                      className="w-full px-3 py-2 text-xs bg-white border border-[#DDD5C4] rounded-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">وصف القسم</label>
                    <textarea
                      rows={3}
                      value={editingCategory?.description || ''}
                      onChange={(e) =>
                        setEditingCategory({
                          ...editingCategory,
                          description: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 text-xs bg-white border border-[#DDD5C4] rounded-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1">ترتيب العرض</label>
                      <input
                        type="number"
                        value={editingCategory?.sortOrder ?? categories.length + 1}
                        onChange={(e) =>
                          setEditingCategory({
                            ...editingCategory,
                            sortOrder: Number(e.target.value || 0),
                          })
                        }
                        className="w-full px-3 py-2 text-xs bg-white border border-[#DDD5C4] rounded-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">قسم فرعي من</label>
                      <select
                        value={editingCategory?.parentId || ''}
                        onChange={(e) =>
                          setEditingCategory({
                            ...editingCategory,
                            parentId: e.target.value ? Number(e.target.value) : null,
                          })
                        }
                        className="w-full px-3 py-2 text-xs bg-white border border-[#DDD5C4] rounded-sm"
                      >
                        <option value="">— قسم رئيسي —</option>
                        {categories
                          .filter((c) => c.id !== editingCategory?.id)
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingCategory?.isVisible !== false}
                      onChange={(e) =>
                        setEditingCategory({
                          ...editingCategory,
                          isVisible: e.target.checked,
                        })
                      }
                    />
                    <span>إظهار القسم للزوار في الموقع العام</span>
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="px-5 py-2 text-xs font-semibold bg-[#193D33] text-[#F5F0E6] rounded-sm"
                    >
                      حفظ القسم
                    </button>
                    {editingCategory && (
                      <button
                        type="button"
                        onClick={() => setEditingCategory(null)}
                        className="px-4 py-2 text-xs border border-[#DDD5C4] bg-white rounded-sm"
                      >
                        إلغاء
                      </button>
                    )}
                  </div>
                </form>
              </div>

              <div className="lg:col-span-7 bg-[#FAF7F0] border border-[#DDD5C4] p-5 rounded-sm">
                <h2 className="font-editorial text-2xl font-bold mb-4">
                  الأقسام الموضوعية الحالية ({categories.length})
                </h2>
                <div className="divide-y divide-[#DDD5C4]">
                  {categories.map((cat) => (
                    <div
                      key={cat.id}
                      className="py-3 flex items-center justify-between gap-4 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-sm text-[#262724]">
                          {cat.name}{' '}
                          <span className="text-[#5C5D57] font-normal tabular-nums">
                            ({cat.bookCount || 0} كتاب)
                          </span>
                        </div>
                        {cat.description && (
                          <p className="text-[#5C5D57] mt-0.5">{cat.description}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setEditingCategory(cat)}
                          className="px-3 py-1 bg-[#EFE9DC] hover:bg-[#DDD5C4] rounded-sm"
                        >
                          تعديل
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeletingCategory(cat);
                            setReassignTargetCategoryId('');
                          }}
                          className="p-1.5 text-red-700 hover:bg-red-100 rounded-sm"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Category Merge / Delete Confirmation Dialog */}
              {deletingCategory && (
                <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
                  <div className="bg-[#FAF7F0] border border-[#DDD5C4] rounded-sm max-w-md w-full p-6 space-y-4">
                    <h3 className="font-editorial text-2xl font-bold">
                      تأكيد حذف أو دمج القسم: {deletingCategory.name}
                    </h3>
                    <p className="text-xs text-[#5C5D57] leading-relaxed">
                      يحتوي هذا القسم على ({deletingCategory.bookCount || 0}) كتاب. يمكنك نقل الكتب التابعة له تلقائياً إلى قسم آخر قبل حذفه:
                    </p>
                    <select
                      value={reassignTargetCategoryId}
                      onChange={(e) => setReassignTargetCategoryId(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white border border-[#DDD5C4] rounded-sm"
                    >
                      <option value="">— حذف التصنيف دون نقل الكتب —</option>
                      {categories
                        .filter((c) => c.id !== deletingCategory.id)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            نقل الكتب إلى: {c.name}
                          </option>
                        ))}
                    </select>
                    <div className="flex justify-end gap-2 pt-3">
                      <button
                        type="button"
                        onClick={() => setDeletingCategory(null)}
                        className="px-4 py-2 text-xs border border-[#DDD5C4] bg-white rounded-sm"
                      >
                        إلغاء
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await apiFetch(
                              `/api/admin/categories/${deletingCategory.id}/delete`,
                              {
                                method: 'POST',
                                body: JSON.stringify({
                                  targetCategoryId: reassignTargetCategoryId
                                    ? Number(reassignTargetCategoryId)
                                    : null,
                                }),
                              }
                            );
                            showNotice('تمت العملية بنجاح.');
                            setDeletingCategory(null);
                            await loadAdminOverview();
                            await onRefreshPublicData();
                          } catch (err: any) {
                            showNotice(err.message, 'error');
                          }
                        }}
                        className="px-4 py-2 text-xs font-semibold bg-red-800 text-white rounded-sm"
                      >
                        تأكيد الحذف
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ==================== TAB 4: SERIES MANAGEMENT ==================== */}
          {activeTab === 'series' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 bg-[#FAF7F0] border border-[#DDD5C4] p-5 rounded-sm h-fit space-y-4">
                <h2 className="font-editorial text-2xl font-bold">
                  {editingSeries?.id ? 'تعديل السلسلة وترتيب الأجزاء' : 'إنشاء سلسلة كتب جديدة'}
                </h2>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!editingSeries?.title?.trim()) return;
                    try {
                      await apiFetch('/api/admin/series', {
                        method: 'POST',
                        body: JSON.stringify(editingSeries),
                      });
                      showNotice('تم حفظ بيانات السلسلة بنجاح.');
                      setEditingSeries(null);
                      await loadAdminOverview();
                      await onRefreshPublicData();
                    } catch (err: any) {
                      showNotice(err.message, 'error');
                    }
                  }}
                  className="space-y-4"
                >
                  <div>
                    <label className="block text-xs font-semibold mb-1">عنوان السلسلة *</label>
                    <input
                      type="text"
                      required
                      value={editingSeries?.title || ''}
                      onChange={(e) =>
                        setEditingSeries(
                          editingSeries
                            ? { ...editingSeries, title: e.target.value }
                            : {
                                title: e.target.value,
                                description: '',
                                isVisible: true,
                                isFeatured: false,
                                sortOrder: seriesList.length + 1,
                                volumes: [],
                              }
                        )
                      }
                      className="w-full px-3 py-2 text-xs bg-white border border-[#DDD5C4] rounded-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">وصف السلسلة</label>
                    <textarea
                      rows={3}
                      value={editingSeries?.description || ''}
                      onChange={(e) =>
                        editingSeries &&
                        setEditingSeries({ ...editingSeries, description: e.target.value })
                      }
                      className="w-full px-3 py-2 text-xs bg-white border border-[#DDD5C4] rounded-sm"
                    />
                  </div>

                  {/* Volumes Assignment & Reordering */}
                  {editingSeries && (
                    <div className="space-y-2">
                      <label className="block text-xs font-semibold">
                        أجزاء ومجلدات السلسلة بالترتيب
                      </label>
                      <div className="space-y-2">
                        {editingSeries.volumes.map((vol, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <span className="text-xs font-semibold w-14 tabular-nums">
                              الجزء {idx + 1}:
                            </span>
                            <select
                              value={vol.bookId}
                              onChange={(e) => {
                                const next = [...editingSeries.volumes];
                                next[idx] = {
                                  bookId: Number(e.target.value),
                                  volumeNumber: idx + 1,
                                };
                                setEditingSeries({ ...editingSeries, volumes: next });
                              }}
                              className="flex-1 px-2 py-1.5 text-xs bg-white border border-[#DDD5C4] rounded-sm"
                            >
                              <option value={0}>— اختر الكتاب —</option>
                              {activeBooks.map((b) => (
                                <option key={b.id} value={b.id}>
                                  {b.title}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => {
                                if (idx === 0) return;
                                const next = [...editingSeries.volumes];
                                const temp = next[idx - 1];
                                next[idx - 1] = { ...next[idx], volumeNumber: idx };
                                next[idx] = { ...temp, volumeNumber: idx + 1 };
                                setEditingSeries({ ...editingSeries, volumes: next });
                              }}
                              className="p-1 border border-[#DDD5C4] bg-white rounded-sm"
                              title="تحريك لأعلى"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const next = editingSeries.volumes
                                  .filter((_, i) => i !== idx)
                                  .map((v, i) => ({ ...v, volumeNumber: i + 1 }));
                                setEditingSeries({ ...editingSeries, volumes: next });
                              }}
                              className="p-1 text-red-700"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingSeries({
                            ...editingSeries,
                            volumes: [
                              ...editingSeries.volumes,
                              {
                                bookId: activeBooks[0]?.id || 0,
                                volumeNumber: editingSeries.volumes.length + 1,
                              },
                            ],
                          })
                        }
                        className="text-xs text-[#193D33] font-medium hover:underline"
                      >
                        + إضافة جزء للسلسلة
                      </button>
                    </div>
                  )}

                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="px-5 py-2 text-xs font-semibold bg-[#193D33] text-[#F5F0E6] rounded-sm"
                    >
                      حفظ السلسلة
                    </button>
                    {editingSeries && (
                      <button
                        type="button"
                        onClick={() => setEditingSeries(null)}
                        className="px-4 py-2 text-xs border border-[#DDD5C4] bg-white rounded-sm"
                      >
                        إلغاء
                      </button>
                    )}
                  </div>
                </form>
              </div>

              <div className="lg:col-span-7 bg-[#FAF7F0] border border-[#DDD5C4] p-5 rounded-sm">
                <h2 className="font-editorial text-2xl font-bold mb-4">
                  السلاسل المسجلة ({seriesList.length})
                </h2>
                {seriesList.length === 0 ? (
                  <p className="text-xs text-[#5C5D57] py-8 text-center">
                    لا توجد سلاسل مضافة بعد.
                  </p>
                ) : (
                  <div className="divide-y divide-[#DDD5C4]">
                    {seriesList.map((s) => (
                      <div
                        key={s.id}
                        className="py-3 flex items-center justify-between gap-4 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-sm">{s.title}</div>
                          <div className="text-[#5C5D57] tabular-nums">
                            عدد الأجزاء: {s.bookCount || 0}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setEditingSeries({
                                id: s.id,
                                title: s.title,
                                slug: s.slug,
                                description: s.description || '',
                                coverUrl: s.coverUrl,
                                isVisible: s.isVisible,
                                isFeatured: s.isFeatured,
                                sortOrder: s.sortOrder,
                                volumes: (s.volumes || []).map((v: any) => ({
                                  bookId: v.bookId,
                                  volumeNumber: v.volumeNumber,
                                })),
                              })
                            }
                            className="px-3 py-1 bg-[#EFE9DC] rounded-sm"
                          >
                            تعديل الأجزاء
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await apiFetch(`/api/admin/series/${s.id}`, {
                                  method: 'DELETE',
                                });
                                showNotice('تم حذف السلسلة.');
                                await loadAdminOverview();
                                await onRefreshPublicData();
                              } catch (err: any) {
                                showNotice(err.message, 'error');
                              }
                            }}
                            className="p-1.5 text-red-700"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ==================== TAB 5: REAL ANALYTICS & REPORTING ==================== */}
          {activeTab === 'analytics' && (
            <div className="space-y-6">
              {/* Date Range Filters & Export */}
              <div className="bg-[#FAF7F0] border border-[#DDD5C4] p-4 rounded-sm flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { id: 'today', label: 'اليوم' },
                    { id: '7d', label: 'آخر ٧ أيام' },
                    { id: '30d', label: 'آخر ٣٠ يوماً' },
                    { id: '12m', label: 'آخر ١٢ شهراً' },
                    { id: 'all', label: 'كل الأوقات' },
                    { id: 'custom', label: 'فترة مخصصة' },
                  ].map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setAnalyticsPeriod(p.id as any);
                        if (p.id !== 'custom') {
                          loadAnalyticsForPeriod(p.id as any);
                        }
                      }}
                      className={`px-3 py-1.5 text-xs rounded-sm font-medium ${
                        analyticsPeriod === p.id
                          ? 'bg-[#193D33] text-[#F5F0E6]'
                          : 'bg-[#EFE9DC] text-[#262724]'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}

                  {analyticsPeriod === 'custom' && (
                    <div className="flex items-center gap-2 text-xs">
                      <input
                        type="date"
                        value={customFrom}
                        onChange={(e) => setCustomFrom(e.target.value)}
                        className="px-2 py-1 bg-white border border-[#DDD5C4] rounded-sm"
                      />
                      <span>إلى</span>
                      <input
                        type="date"
                        value={customTo}
                        onChange={(e) => setCustomTo(e.target.value)}
                        className="px-2 py-1 bg-white border border-[#DDD5C4] rounded-sm"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          loadAnalyticsForPeriod('custom', customFrom, customTo)
                        }
                        className="px-3 py-1 bg-[#193D33] text-[#F5F0E6] rounded-sm"
                      >
                        تطبيق
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleExportAnalyticsCsv}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#B2945D] text-[#193D33] rounded-sm"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>تصدير التقرير (CSV / Excel)</span>
                </button>
              </div>

              {/* Note on Honest Analytics Metrics */}
              <div className="text-xs text-[#5C5D57] bg-[#FAF7F0] border border-[#DDD5C4] px-4 py-2.5 rounded-sm">
                ملاحظة منهجية: يتم حساب «الزوار الفريدين» خلال الفترة المحددة ببصمة يومية تحترم الخصوصية دون تخزين عناوين IP خام، كما أن «مرات فتح القارئ» تعني فتح ملف الـ PDF للقراءة ولا تعني بالضرورة إتمام قراءة الكتاب كاملاً.
              </div>

              {/* Summary Metric Cards */}
              {analyticsReport && (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 tabular-nums">
                    <div className="bg-[#FAF7F0] border border-[#DDD5C4] p-4 rounded-sm">
                      <div className="text-xs text-[#5C5D57]">زوار فريدون (بالفترة)</div>
                      <div className="text-2xl font-bold text-[#193D33] mt-1">
                        {analyticsReport.summary.uniqueVisitors}
                      </div>
                    </div>
                    <div className="bg-[#FAF7F0] border border-[#DDD5C4] p-4 rounded-sm">
                      <div className="text-xs text-[#5C5D57]">الجلسات</div>
                      <div className="text-2xl font-bold text-[#193D33] mt-1">
                        {analyticsReport.summary.uniqueSessions}
                      </div>
                    </div>
                    <div className="bg-[#FAF7F0] border border-[#DDD5C4] p-4 rounded-sm">
                      <div className="text-xs text-[#5C5D57]">إجمالي مشاهدات الصفحات</div>
                      <div className="text-2xl font-bold text-[#193D33] mt-1">
                        {analyticsReport.summary.pageViews}
                      </div>
                    </div>
                    <div className="bg-[#FAF7F0] border border-[#DDD5C4] p-4 rounded-sm">
                      <div className="text-xs text-[#5C5D57]">مشاهدات صفحات الكتب</div>
                      <div className="text-2xl font-bold text-[#193D33] mt-1">
                        {analyticsReport.summary.bookDetailViews}
                      </div>
                    </div>
                    <div className="bg-[#FAF7F0] border border-[#DDD5C4] p-4 rounded-sm">
                      <div className="text-xs text-[#5C5D57]">مرات فتح قارئ PDF</div>
                      <div className="text-2xl font-bold text-[#193D33] mt-1">
                        {analyticsReport.summary.readerOpens}
                      </div>
                    </div>
                    <div className="bg-[#FAF7F0] border border-[#DDD5C4] p-4 rounded-sm">
                      <div className="text-xs text-[#5C5D57]">مرات تحميل الكتب</div>
                      <div className="text-2xl font-bold text-[#193D33] mt-1">
                        {analyticsReport.summary.downloadClicks}
                      </div>
                    </div>
                  </div>

                  {/* Ranked Books Performance Table */}
                  <div className="bg-[#FAF7F0] border border-[#DDD5C4] p-5 rounded-sm">
                    <h3 className="font-editorial text-xl font-bold mb-4">
                      ترتيب الكتب حسب التفاعل الفعلي (اضغط على أي كتاب لتفاصيله)
                    </h3>
                    {analyticsReport.rankedBooks.length === 0 ? (
                      <p className="text-xs text-[#5C5D57] py-6 text-center">
                        لا توجد بيانات كتب مسجلة بعد.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-right text-xs tabular-nums">
                          <thead className="bg-[#EFE9DC] border-b border-[#DDD5C4]">
                            <tr>
                              <th className="p-2.5">الكتاب</th>
                              <th className="p-2.5">مشاهدات الصفحة</th>
                              <th className="p-2.5">مرات فتح القارئ</th>
                              <th className="p-2.5">مرات التحميل</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#DDD5C4]">
                            {analyticsReport.rankedBooks.map((rb) => (
                              <tr key={rb.bookId} className="hover:bg-[#EFE9DC]/40">
                                <td className="p-2.5 font-semibold">{rb.title}</td>
                                <td className="p-2.5">{rb.views}</td>
                                <td className="p-2.5">{rb.readerOpens}</td>
                                <td className="p-2.5">{rb.downloads}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Devices, Countries, Referrers Breakdown */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6 tabular-nums">
                    <div className="bg-[#FAF7F0] border border-[#DDD5C4] p-4 rounded-sm">
                      <h4 className="font-editorial text-lg font-bold mb-3">فئات الأجهزة</h4>
                      {analyticsReport.devices.map((d, i) => (
                        <div key={i} className="flex justify-between text-xs py-1">
                          <span>{d.label}</span>
                          <span className="font-semibold">{d.count}</span>
                        </div>
                      ))}
                    </div>
                    <div className="bg-[#FAF7F0] border border-[#DDD5C4] p-4 rounded-sm">
                      <h4 className="font-editorial text-lg font-bold mb-3">الدول التقريبية</h4>
                      {analyticsReport.countries.map((c, i) => (
                        <div key={i} className="flex justify-between text-xs py-1">
                          <span>{c.label}</span>
                          <span className="font-semibold">{c.count}</span>
                        </div>
                      ))}
                    </div>
                    <div className="bg-[#FAF7F0] border border-[#DDD5C4] p-4 rounded-sm">
                      <h4 className="font-editorial text-lg font-bold mb-3">مصادر الزيارات</h4>
                      {analyticsReport.referrers.map((r, i) => (
                        <div key={i} className="flex justify-between text-xs py-1">
                          <span className="truncate max-w-[180px]">{r.label}</span>
                          <span className="font-semibold">{r.count}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* ==================== TAB 6: HOMEPAGE & SITE SETTINGS ==================== */}
          {activeTab === 'homepage' && settingsForm && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await apiFetch('/api/admin/settings', {
                    method: 'POST',
                    body: JSON.stringify(settingsForm),
                  });
                  showNotice('تم حفظ إعدادات الموقع والصفحة الرئيسية بنجاح.');
                  await loadAdminOverview();
                  await onRefreshPublicData();
                } catch (err: any) {
                  showNotice(err.message, 'error');
                }
              }}
              className="bg-[#FAF7F0] border border-[#DDD5C4] p-6 rounded-sm space-y-6"
            >
              <div className="flex items-center justify-between pb-4 border-b border-[#DDD5C4]">
                <h2 className="font-editorial text-2xl font-bold">
                  إعدادات الهوية والصفحة الرئيسية
                </h2>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold bg-[#193D33] text-[#F5F0E6] rounded-sm"
                >
                  <Save className="w-4 h-4" />
                  <span>حفظ جميع الإعدادات</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    الاسم الرسمي للموقع (ثابت ومعتمد)
                  </label>
                  <input
                    type="text"
                    value={settingsForm.siteName}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, siteName: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs bg-white border border-[#DDD5C4] rounded-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    الصفة المهنية تحت الاسم
                  </label>
                  <input
                    type="text"
                    value={settingsForm.authorTitle}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, authorTitle: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs bg-white border border-[#DDD5C4] rounded-sm"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold mb-1">
                    النص التعريفي في مقدمة الصفحة الرئيسية (Hero)
                  </label>
                  <textarea
                    rows={3}
                    value={settingsForm.heroIntro}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, heroIntro: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs bg-white border border-[#DDD5C4] rounded-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    البريد الإلكتروني للتواصل العام
                  </label>
                  <input
                    type="email"
                    value={settingsForm.contactEmail || ''}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, contactEmail: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs bg-white border border-[#DDD5C4] rounded-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    رقم الهاتف / الواتساب للتواصل (اختياري)
                  </label>
                  <input
                    type="text"
                    value={settingsForm.contactPhone || ''}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, contactPhone: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs bg-white border border-[#DDD5C4] rounded-sm"
                  />
                </div>
                {(() => {
                  let socials: Record<string, string> = {};
                  try {
                    socials = JSON.parse(settingsForm.socialLinksJson || '{}');
                  } catch {
                    socials = {};
                  }
                  const updateSocial = (key: string, val: string) => {
                    setSettingsForm({
                      ...settingsForm,
                      socialLinksJson: JSON.stringify({ ...socials, [key]: val }),
                    });
                  };
                  return (
                    <>
                      <div>
                        <label className="block text-xs font-semibold mb-1">
                          رابط الواتساب المباشر (WhatsApp)
                        </label>
                        <input
                          type="url"
                          dir="ltr"
                          placeholder="https://wa.me/201002485679"
                          value={socials.whatsapp || ''}
                          onChange={(e) => updateSocial('whatsapp', e.target.value)}
                          className="w-full px-3 py-2 text-xs bg-white border border-[#DDD5C4] rounded-sm text-left"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">
                          رابط صفحة فيسبوك (اختياري)
                        </label>
                        <input
                          type="url"
                          dir="ltr"
                          value={socials.facebook || ''}
                          onChange={(e) => updateSocial('facebook', e.target.value)}
                          className="w-full px-3 py-2 text-xs bg-white border border-[#DDD5C4] rounded-sm text-left"
                        />
                      </div>
                    </>
                  );
                })()}
              </div>

              {/* Homepage Sections Ordering & Visibility */}
              <div className="pt-4 border-t border-[#DDD5C4]">
                <h3 className="font-editorial text-xl font-bold mb-3">
                  ترتيب وإظهار أقسام الصفحة الرئيسية
                </h3>
                {(() => {
                  let secs: HomepageSectionConfig[] = [];
                  try {
                    secs = JSON.parse(settingsForm.sectionsConfigJson || '[]');
                  } catch {
                    secs = [];
                  }
                  secs.sort((a, b) => a.order - b.order);

                  const updateSecs = (next: HomepageSectionConfig[]) => {
                    setSettingsForm({
                      ...settingsForm,
                      sectionsConfigJson: JSON.stringify(next),
                    });
                  };

                  return (
                    <div className="space-y-2 max-w-xl">
                      {secs.map((sec, idx) => (
                        <div
                          key={sec.id}
                          className="p-3 bg-white border border-[#DDD5C4] rounded-sm flex items-center justify-between text-xs"
                        >
                          <label className="flex items-center gap-2 cursor-pointer font-medium">
                            <input
                              type="checkbox"
                              checked={sec.visible}
                              onChange={(e) => {
                                const next = [...secs];
                                next[idx] = { ...sec, visible: e.target.checked };
                                updateSecs(next);
                              }}
                            />
                            <span>{sec.title}</span>
                          </label>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                if (idx === 0) return;
                                const next = [...secs];
                                const temp = next[idx - 1];
                                next[idx - 1] = { ...next[idx], order: idx };
                                next[idx] = { ...temp, order: idx + 1 };
                                updateSecs(next);
                              }}
                              className="p-1 border border-[#DDD5C4] rounded-sm"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (idx === secs.length - 1) return;
                                const next = [...secs];
                                const temp = next[idx + 1];
                                next[idx + 1] = { ...next[idx], order: idx + 2 };
                                next[idx] = { ...temp, order: idx + 1 };
                                updateSecs(next);
                              }}
                              className="p-1 border border-[#DDD5C4] rounded-sm"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </form>
          )}

          {/* ==================== TAB 7: AUTHOR BIOGRAPHY ==================== */}
          {activeTab === 'biography' && profileForm && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await apiFetch('/api/admin/author-profile', {
                    method: 'POST',
                    body: JSON.stringify(profileForm),
                  });
                  showNotice('تم حفظ السيرة الذاتية والصورة الشخصية بنجاح.');
                  await loadAdminOverview();
                  await onRefreshPublicData();
                } catch (err: any) {
                  showNotice(err.message, 'error');
                }
              }}
              className="bg-[#FAF7F0] border border-[#DDD5C4] p-6 rounded-sm space-y-6"
            >
              <div className="flex items-center justify-between pb-4 border-b border-[#DDD5C4]">
                <h2 className="font-editorial text-2xl font-bold">
                  تحرير السيرة الذاتية لـ الكاتب جهاد{'\u00A0'}حجاج
                </h2>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold bg-[#193D33] text-[#F5F0E6] rounded-sm"
                >
                  <Save className="w-4 h-4" />
                  <span>حفظ السيرة الذاتية</span>
                </button>
              </div>

              {/* Authentic Portrait Upload */}
              <div className="p-4 bg-white border border-[#DDD5C4] rounded-sm flex flex-wrap items-center gap-6">
                <div className="w-24 h-32 bg-[#193D33] rounded-sm overflow-hidden flex items-center justify-center text-[#D4BE94] text-xs text-center p-2">
                  {profileForm.portraitUrl ? (
                    <img
                      src={assetUrl(profileForm.portraitUrl)}
                      alt="الصورة الشخصية"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>بدون صورة شخصية بعد</span>
                  )}
                </div>
                <div className="space-y-2">
                  <div className="text-xs font-semibold">
                    الصورة الشخصية الرسمية للكاتب
                  </div>
                  <p className="text-[11px] text-[#5C5D57]">
                    ارفع الصورة الحقيقية المعتمدة للكاتب لتظهر في الصفحة الرئيسية وصفحة السيرة الذاتية.
                  </p>
                  <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#193D33] text-[#F5F0E6] rounded-sm cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>رفع صورة شخصية للكاتب</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        try {
                          const res = await handleFileUpload(f, 'cover');
                          setProfileForm({ ...profileForm, portraitUrl: res.publicUrl });
                          showNotice('تم رفع الصورة الشخصية. اضغط حفظ لتثبيتها.');
                        } catch (err: any) {
                          showNotice(err.message, 'error');
                        }
                      }}
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  نبذة مختصرة (تظهر في الصفحة الرئيسية ومقدمة السيرة)
                </label>
                <textarea
                  rows={3}
                  value={profileForm.shortBio}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, shortBio: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs bg-white border border-[#DDD5C4] rounded-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  السيرة الذاتية التفصيلية الكاملة
                </label>
                <textarea
                  rows={7}
                  value={profileForm.fullBio}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, fullBio: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs bg-white border border-[#DDD5C4] rounded-sm"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    الخلفية الأدبية والتأليفية
                  </label>
                  <textarea
                    rows={4}
                    value={profileForm.literaryBackground || ''}
                    onChange={(e) =>
                      setProfileForm({
                        ...profileForm,
                        literaryBackground: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 text-xs bg-white border border-[#DDD5C4] rounded-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    المسيرة الصحفية والإعلامية
                  </label>
                  <textarea
                    rows={4}
                    value={profileForm.journalisticBackground || ''}
                    onChange={(e) =>
                      setProfileForm({
                        ...profileForm,
                        journalisticBackground: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 text-xs bg-white border border-[#DDD5C4] rounded-sm"
                  />
                </div>
              </div>
            </form>
          )}

          {/* ==================== TAB 8: PRIVATE JOURNALISTIC ARCHIVE ==================== */}
          {activeTab === 'articles' && (
            <div className="space-y-6">
              {/* Public Archive Visibility Toggle */}
              {settingsForm && (
                <div className="bg-[#FAF7F0] border border-[#DDD5C4] p-4 rounded-sm flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="font-editorial text-xl font-bold">
                      حالة قسم الأرشيف الصحفي للجمهور:{' '}
                      <span
                        className={
                          settingsForm.archivePublicEnabled
                            ? 'text-emerald-800'
                            : 'text-amber-800'
                        }
                      >
                        {settingsForm.archivePublicEnabled
                          ? 'مفعّل للزوار'
                          : 'معطّل ومخفي عن الجمهور (افتراضي)'}
                      </span>
                    </div>
                    <p className="text-xs text-[#5C5D57] mt-0.5">
                      يمكنك حفظ مقالاتك وقصاصاتك الصحفية هنا كأرشيف خاص، وتفعيل القسم للجمهور في المستقبل بنقرة واحدة دون أي تعديل برمجي.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const nextState = !settingsForm.archivePublicEnabled;
                      try {
                        await apiFetch('/api/admin/settings', {
                          method: 'POST',
                          body: JSON.stringify({
                            ...settingsForm,
                            archivePublicEnabled: nextState,
                          }),
                        });
                        setSettingsForm({
                          ...settingsForm,
                          archivePublicEnabled: nextState,
                        });
                        showNotice(
                          nextState
                            ? 'تم تفعيل قسم الأرشيف الصحفي للجمهور.'
                            : 'تم إخفاء قسم الأرشيف الصحفي عن الجمهور.'
                        );
                        await onRefreshPublicData();
                      } catch (err: any) {
                        showNotice(err.message, 'error');
                      }
                    }}
                    className="px-4 py-2 text-xs font-semibold bg-[#193D33] text-[#F5F0E6] rounded-sm"
                  >
                    {settingsForm.archivePublicEnabled
                      ? 'إخفاء الأرشيف عن الجمهور'
                      : 'تفعيل الأرشيف للجمهور'}
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-5 bg-[#FAF7F0] border border-[#DDD5C4] p-5 rounded-sm space-y-4">
                  <h3 className="font-editorial text-2xl font-bold">
                    {editingArticle?.id ? 'تعديل مقال أرشيفي' : 'إضافة مقال صحفي للأرشيف'}
                  </h3>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!editingArticle?.title?.trim()) return;
                      try {
                        await apiFetch('/api/admin/articles', {
                          method: 'POST',
                          body: JSON.stringify(editingArticle),
                        });
                        showNotice('تم حفظ المقال في الأرشيف.');
                        setEditingArticle(null);
                        await loadAdminOverview();
                        await onRefreshPublicData();
                      } catch (err: any) {
                        showNotice(err.message, 'error');
                      }
                    }}
                    className="space-y-3"
                  >
                    <div>
                      <label className="block text-xs font-semibold mb-1">عنوان المقال *</label>
                      <input
                        type="text"
                        required
                        value={editingArticle?.title || ''}
                        onChange={(e) =>
                          setEditingArticle({ ...editingArticle, title: e.target.value })
                        }
                        className="w-full px-3 py-2 text-xs bg-white border border-[#DDD5C4] rounded-sm"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold mb-1">
                          اسم الجريدة / المطبوعة
                        </label>
                        <input
                          type="text"
                          value={editingArticle?.publicationName || ''}
                          onChange={(e) =>
                            setEditingArticle({
                              ...editingArticle,
                              publicationName: e.target.value,
                            })
                          }
                          className="w-full px-3 py-2 text-xs bg-white border border-[#DDD5C4] rounded-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">
                          تاريخ النشر
                        </label>
                        <input
                          type="text"
                          placeholder="مثال: مايو ٢٠١٤"
                          value={editingArticle?.publicationDate || ''}
                          onChange={(e) =>
                            setEditingArticle({
                              ...editingArticle,
                              publicationDate: e.target.value,
                            })
                          }
                          className="w-full px-3 py-2 text-xs bg-white border border-[#DDD5C4] rounded-sm"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">نص المقال</label>
                      <textarea
                        rows={5}
                        value={editingArticle?.body || ''}
                        onChange={(e) =>
                          setEditingArticle({ ...editingArticle, body: e.target.value })
                        }
                        className="w-full px-3 py-2 text-xs bg-white border border-[#DDD5C4] rounded-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">حالة المقال</label>
                      <select
                        value={editingArticle?.status || 'draft'}
                        onChange={(e) =>
                          setEditingArticle({
                            ...editingArticle,
                            status: e.target.value as any,
                          })
                        }
                        className="w-full px-3 py-2 text-xs bg-white border border-[#DDD5C4] rounded-sm"
                      >
                        <option value="draft">مسودة أرشيفية محمية</option>
                        <option value="published">منشور (يظهر عند تفعيل الأرشيف العام)</option>
                      </select>
                    </div>
                    <div className="flex gap-2 pt-2">
                      <button
                        type="submit"
                        className="px-5 py-2 text-xs font-semibold bg-[#193D33] text-[#F5F0E6] rounded-sm"
                      >
                        حفظ المقال
                      </button>
                      {editingArticle && (
                        <button
                          type="button"
                          onClick={() => setEditingArticle(null)}
                          className="px-4 py-2 text-xs border border-[#DDD5C4] bg-white rounded-sm"
                        >
                          إلغاء
                        </button>
                      )}
                    </div>
                  </form>
                </div>

                <div className="lg:col-span-7 bg-[#FAF7F0] border border-[#DDD5C4] p-5 rounded-sm">
                  <h3 className="font-editorial text-2xl font-bold mb-4">
                    المواد المحفوظة في الأرشيف ({articles.length})
                  </h3>
                  {articles.length === 0 ? (
                    <p className="text-xs text-[#5C5D57] py-8 text-center">
                      لا توجد مقالات أرشيفية محفوظة بعد.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#DDD5C4]">
                      {articles.map((art) => (
                        <div
                          key={art.id}
                          className="py-3 flex items-center justify-between gap-4 text-xs"
                        >
                          <div>
                            <div className="font-semibold text-sm">{art.title}</div>
                            <div className="text-[#5C5D57]">
                              {art.publicationName || 'بدون مطبوعة'} ·{' '}
                              {art.status === 'published' ? 'منشور' : 'مسودة خاصة'}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingArticle(art)}
                              className="px-3 py-1 bg-[#EFE9DC] rounded-sm"
                            >
                              تعديل
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await apiFetch(`/api/admin/articles/${art.id}`, {
                                    method: 'DELETE',
                                  });
                                  showNotice('تم حذف المقال الأرشيفي.');
                                  await loadAdminOverview();
                                } catch (err: any) {
                                  showNotice(err.message, 'error');
                                }
                              }}
                              className="p-1.5 text-red-700"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ==================== TAB 8.5: NEWSLETTER SUBSCRIBERS ==================== */}
          {activeTab === 'newsletter' && currentUser.role !== 'editor' && (
            <div className="space-y-6">
              <div className="bg-[#FAF7F0] border border-[#DDD5C4] p-6 rounded-sm flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-editorial text-2xl font-bold">
                    المشتركون في القائمة البريدية
                  </h2>
                  <p className="text-xs text-[#5C5D57] mt-1">
                    قائمة الزوار المسجلين لمتابعة آخر إصدارات الكاتب جهاد{'\u00A0'}حجاج، مع إمكانية تصديرها كملف CSV.
                  </p>
                </div>
                {['super_admin', 'admin'].includes(currentUser.role) && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const res = await backendFetch('/api/admin/newsletter/export', {
                          headers: { Authorization: `Bearer ${authToken}` },
                        });
                        if (!res.ok) throw new Error('تعذر تصدير القائمة.');
                        const blob = await res.blob();
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `gehad-hagag-newsletter-${new Date().toISOString().slice(0, 10)}.csv`;
                        document.body.appendChild(a);
                        a.click();
                        a.remove();
                        URL.revokeObjectURL(url);
                      } catch (err: any) {
                        showNotice(err.message || 'تعذر التصدير.', 'error');
                      }
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#193D33] text-[#F5F0E6] rounded-sm"
                  >
                    <Download className="w-4 h-4" />
                    <span>تصدير المشتركين (CSV)</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 tabular-nums">
                <div className="bg-[#FAF7F0] border border-[#DDD5C4] p-4 rounded-sm">
                  <div className="text-xs text-[#5C5D57]">إجمالي المسجلين</div>
                  <div className="text-2xl font-bold text-[#193D33] mt-1">
                    {subscribers.length}
                  </div>
                </div>
                <div className="bg-[#FAF7F0] border border-[#DDD5C4] p-4 rounded-sm">
                  <div className="text-xs text-[#5C5D57]">مشتركون نشطون</div>
                  <div className="text-2xl font-bold text-emerald-800 mt-1">
                    {subscribers.filter((s) => s.status === 'active').length}
                  </div>
                </div>
                <div className="bg-[#FAF7F0] border border-[#DDD5C4] p-4 rounded-sm">
                  <div className="text-xs text-[#5C5D57]">ملغى اشتراكهم</div>
                  <div className="text-2xl font-bold text-[#5C5D57] mt-1">
                    {subscribers.filter((s) => s.status !== 'active').length}
                  </div>
                </div>
              </div>

              <div className="bg-[#FAF7F0] border border-[#DDD5C4] rounded-sm overflow-hidden">
                {subscribers.length === 0 ? (
                  <div className="p-10 text-center text-xs text-[#5C5D57]">
                    لا يوجد مشتركون في القائمة البريدية بعد. بمجرد اشتراك الزوار من أسفل الصفحة ستظهر بياناتهم هنا.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-right text-xs">
                      <thead className="bg-[#EFE9DC] text-[#262724] border-b border-[#DDD5C4]">
                        <tr>
                          <th className="py-3 px-4 font-semibold">البريد الإلكتروني</th>
                          <th className="py-3 px-4 font-semibold">الاسم</th>
                          <th className="py-3 px-4 font-semibold">الحالة</th>
                          <th className="py-3 px-4 font-semibold">تاريخ الاشتراك</th>
                          <th className="py-3 px-4 font-semibold">إجراءات</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#DDD5C4]">
                        {subscribers.map((sub) => (
                          <tr key={sub.id} className="hover:bg-[#F5F0E6]/60">
                            <td className="py-3 px-4 font-medium" dir="ltr">
                              <span className="inline-block text-right">{sub.email}</span>
                            </td>
                            <td className="py-3 px-4 text-[#5C5D57]">
                              {sub.name || '—'}
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`inline-block px-2 py-0.5 rounded-sm text-[11px] font-medium ${
                                  sub.status === 'active'
                                    ? 'bg-emerald-950/10 text-emerald-800 border border-emerald-700/20'
                                    : 'bg-stone-200 text-stone-700'
                                }`}
                              >
                                {sub.status === 'active' ? 'نشط' : 'ملغي'}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-[#5C5D57] tabular-nums">
                              {formatArabicDate(sub.createdAt)}
                            </td>
                            <td className="py-3 px-4">
                              {['super_admin', 'admin'].includes(currentUser.role) ? (
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        const nextStatus =
                                          sub.status === 'active' ? 'unsubscribed' : 'active';
                                        await apiFetch(`/api/admin/newsletter/${sub.id}`, {
                                          method: 'PATCH',
                                          body: JSON.stringify({ status: nextStatus }),
                                        });
                                        showNotice('تم تحديث حالة المشترك.');
                                        await loadAdminOverview();
                                      } catch (err: any) {
                                        showNotice(err.message, 'error');
                                      }
                                    }}
                                    className="px-2.5 py-1 bg-[#EFE9DC] hover:bg-[#DDD5C4] rounded-sm"
                                  >
                                    {sub.status === 'active' ? 'إلغاء التفعيل' : 'إعادة تفعيل'}
                                  </button>
                                  <button
                                    type="button"
                                    aria-label="حذف المشترك"
                                    onClick={async () => {
                                      try {
                                        await apiFetch(`/api/admin/newsletter/${sub.id}`, {
                                          method: 'DELETE',
                                        });
                                        showNotice('تم حذف المشترك من القائمة.');
                                        await loadAdminOverview();
                                      } catch (err: any) {
                                        showNotice(err.message, 'error');
                                      }
                                    }}
                                    className="p-1.5 text-red-700 hover:bg-red-50 rounded-sm"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <span className="text-[#5C5D57]">عرض فقط</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ==================== TAB 9: MULTI-ADMIN RBAC, BACKUP & OWNER GUIDE ==================== */}
          {activeTab === 'users' && currentUser.role === 'super_admin' && (
            <div className="space-y-6">
              {/* Database Backup & Permanent Data Preservation Box */}
              <div className="bg-[#FAF7F0] border border-[#DDD5C4] p-6 rounded-sm flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-editorial text-2xl font-bold">
                    النسخ الاحتياطي وحماية البيانات الدائمة
                  </h2>
                  <p className="text-xs text-[#5C5D57] mt-1 max-w-2xl leading-relaxed">
                    يمكنك في أي وقت تحميل نسخة احتياطية كاملة (JSON) لجميع الكتب، الأقسام، السلاسل، السيرة الذاتية، والمقالات المحفوظة في قاعدة بيانات PostgreSQL للاحتفاظ بها على جهازك الشخصي.
                  </p>
                </div>
                {currentUser.role === 'super_admin' && (
                  <button
                    type="button"
                    onClick={handleDownloadBackupJson}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold bg-[#193D33] text-[#F5F0E6] rounded-sm"
                  >
                    <Download className="w-4 h-4" />
                    <span>تحميل نسخة احتياطية كاملة (JSON)</span>
                  </button>
                )}
              </div>

              {/* Multi-Admin Role Management */}
              {currentUser.role === 'super_admin' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-5 bg-[#FAF7F0] border border-[#DDD5C4] p-5 rounded-sm space-y-4">
                    <h3 className="font-editorial text-xl font-bold">
                      دعوة مدير أو محرر جديد
                    </h3>
                    <p className="text-xs text-[#5C5D57] leading-relaxed">
                      أضف البريد الإلكتروني (Gmail) للشخص الذي ترغب في منحه صلاحية الدخول للوحة التحكم. بمجرد تسجيل دخوله بنفس البريد سيحصل تلقائياً على الصلاحية المحددة.
                    </p>
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!inviteEmail.trim()) return;
                        try {
                          await apiFetch('/api/admin/users/invite', {
                            method: 'POST',
                            body: JSON.stringify({
                              email: inviteEmail,
                              role: inviteRole,
                            }),
                          });
                          showNotice('تم حفظ الدعوة وتحديث الصلاحية بنجاح.');
                          setInviteEmail('');
                          await loadAdminOverview();
                        } catch (err: any) {
                          showNotice(err.message, 'error');
                        }
                      }}
                      className="space-y-3"
                    >
                      <div>
                        <label className="block text-xs font-semibold mb-1">
                          البريد الإلكتروني *
                        </label>
                        <input
                          type="email"
                          required
                          value={inviteEmail}
                          onChange={(e) => setInviteEmail(e.target.value)}
                          placeholder="example@gmail.com"
                          className="w-full px-3 py-2 text-xs bg-white border border-[#DDD5C4] rounded-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">
                          مستوى الصلاحية
                        </label>
                        <select
                          value={inviteRole}
                          onChange={(e) => setInviteRole(e.target.value as any)}
                          className="w-full px-3 py-2 text-xs bg-white border border-[#DDD5C4] rounded-sm"
                        >
                          <option value="editor">
                            محرر (إضافة وتعديل الكتب والمقالات فقط)
                          </option>
                          <option value="admin">
                            مدير (إدارة الكتب والأقسام والسلاسل والإعدادات)
                          </option>
                          <option value="super_admin">
                            مدير عام (كامل الصلاحيات وإدارة المستخدمين)
                          </option>
                        </select>
                      </div>
                      <button
                        type="submit"
                        className="px-5 py-2 text-xs font-semibold bg-[#193D33] text-[#F5F0E6] rounded-sm"
                      >
                        منح الصلاحية / إرسال الدعوة
                      </button>
                    </form>
                  </div>

                  <div className="lg:col-span-7 bg-[#FAF7F0] border border-[#DDD5C4] p-5 rounded-sm space-y-4">
                    <h3 className="font-editorial text-xl font-bold">
                      الحسابات المسجلة والدعوات المعلقة
                    </h3>
                    <div className="divide-y divide-[#DDD5C4] text-xs">
                      {usersList.map((u) => (
                        <div
                          key={u.id}
                          className="py-2.5 flex flex-wrap items-center justify-between gap-2"
                        >
                          <div>
                            <div className="font-semibold">{u.email}</div>
                            <div className="text-[#5C5D57]">
                              الدور الحالي: {u.role} · الحالة:{' '}
                              {u.isActive ? 'نشط' : 'موقوف'}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <select
                              value={u.role}
                              onChange={async (e) => {
                                try {
                                  await apiFetch(`/api/admin/users/${u.id}`, {
                                    method: 'PATCH',
                                    body: JSON.stringify({ role: e.target.value }),
                                  });
                                  showNotice('تم تحديث صلاحية المستخدم.');
                                  await loadAdminOverview();
                                } catch (err: any) {
                                  showNotice(err.message, 'error');
                                }
                              }}
                              className="px-2 py-1 bg-white border border-[#DDD5C4] rounded-sm"
                            >
                              <option value="super_admin">مدير عام</option>
                              <option value="admin">مدير</option>
                              <option value="editor">محرر</option>
                              <option value="visitor">إلغاء الصلاحية (زائر)</option>
                            </select>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Built-in Non-Technical Arabic Owner Guide */}
              <div className="bg-[#FAF7F0] border border-[#DDD5C4] p-6 rounded-sm space-y-4">
                <div className="flex items-center gap-2">
                  <HelpCircle className="w-5 h-5 text-[#193D33]" />
                  <h2 className="font-editorial text-2xl font-bold">
                    الدليل المبسط للمالك (شرح كامل بدون تعقيد برمجي)
                  </h2>
                </div>
                <p className="text-xs text-[#5C5D57]">
                  تم أيضاً حفظ نسخة كاملة ومفصلة من هذا الدليل في ملف <code>OWNER_GUIDE_AR.md</code> داخل ملفات المشروع لتكون مرجعاً دائماً لك عند التصدير إلى GitHub.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs leading-relaxed">
                  <div className="p-4 bg-white border border-[#DDD5C4] rounded-sm">
                    <h4 className="font-bold text-sm text-[#193D33] mb-1">
                      ١. كيف أضيف كتاباً جديداً وأرفع ملف الـ PDF؟
                    </h4>
                    <p className="text-[#5C5D57]">
                      من القائمة الجانبية اختر «إدارة الكتب والرفع» ثم اضغط «إضافة كتاب جديد». اكتب العنوان والوصف، واختر الأقسام، ثم اضغط «رفع صورة الغلاف» و«رفع ملف الكتاب PDF». يمكنك اختيار حالة الكتاب «مسودة» لمعاينته أولاً، أو «منشور للجمهور» ليظهر فوراً في المكتبة.
                    </p>
                  </div>
                  <div className="p-4 bg-white border border-[#DDD5C4] rounded-sm">
                    <h4 className="font-bold text-sm text-[#193D33] mb-1">
                      ٢. هل تضيع الكتب أو الإحصائيات عند تعديل الكود مستقبلاً؟
                    </h4>
                    <p className="text-[#5C5D57]">
                      لا إطلاقاً. تم فصل قاعدة البيانات (PostgreSQL) وملفات الـ PDF المرفوعة عن كود التصميم تماماً، ولا يوجد أي كود يمسح البيانات عند إعادة تشغيل أو تحديث الموقع.
                    </p>
                  </div>
                  <div className="p-4 bg-white border border-[#DDD5C4] rounded-sm">
                    <h4 className="font-bold text-sm text-[#193D33] mb-1">
                      ٣. كيف أتحكم في السماح بالقراءة أو التحميل؟
                    </h4>
                    <p className="text-[#5C5D57]">
                      داخل صفحة إضافة أو تعديل أي كتاب، ستجد خيارين مستقلين: «إتاحة القراءة الإلكترونية المباشرة» و«السماح بتحميل ملف الـ PDF». يمكنك تفعيل القراءة فقط وإلغاء التحميل، أو تفعيلهما معاً، أو عرض الكتاب كصفحة تعريفية بدون ملف.
                    </p>
                  </div>
                  <div className="p-4 bg-white border border-[#DDD5C4] rounded-sm">
                    <h4 className="font-bold text-sm text-[#193D33] mb-1">
                      ٤. كيف أربط الموقع بمحرك بحث Google بعد الإطلاق؟
                    </h4>
                    <p className="text-[#5C5D57]">
                      الموقع مجهز تلقائياً بخريطة موقع ديناميكية على الرابط <code>/sitemap.xml</code> وبيانات <code>Schema.org</code> لكل كتاب. بعد إطلاق الموقع رسمياً، افتح أداة Google Search Console المجانية، أضف رابط موقعك، وأرسل الرابط <code>/sitemap.xml</code> ليتم أرشفة جميع كتبك تلقائياً.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
