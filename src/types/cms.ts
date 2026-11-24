export interface CategoryItem {
  id: number;
  slug: string;
  name: string;
  description: string | null;
  parentId: number | null;
  sortOrder: number;
  isVisible: boolean;
  isArchived: boolean;
  iconName: string | null;
  bookCount?: number;
}

export interface SeriesLinkItem {
  seriesId: number;
  seriesTitle?: string;
  seriesSlug?: string;
  volumeNumber: number;
}

export interface BookFileItem {
  id: number;
  bookId: number | null;
  fileType: 'pdf' | 'cover' | 'archive';
  originalName: string;
  storageKey: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface BookItem {
  id: number;
  slug: string;
  title: string;
  subtitle: string | null;
  shortDescription: string | null;
  /** Omitted from the public bootstrap payload; loaded via /api/public/books/:slug. */
  fullDescription?: string | null;
  publicationYear: number | null;
  publisher: string | null;
  pageCount: number | null;
  isbn: string | null;
  keywords: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  status: 'draft' | 'published' | 'archived';
  isFeatured: boolean;
  featuredPriority: number;
  allowReading: boolean;
  allowDownload: boolean;
  coverUrl: string | null;
  pdfFileId: number | null;
  viewCount: number;
  readerOpenCount: number;
  downloadCount: number;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
  categories?: CategoryItem[];
  categoryIds?: number[];
  seriesLinks?: SeriesLinkItem[];
  seriesAssignments?: Array<{ seriesId: number; volumeNumber: number }>;
  pdfFile?: BookFileItem | null;
  volumeNumber?: number;
}

export interface SeriesItem {
  id: number;
  slug: string;
  title: string;
  description: string | null;
  coverUrl: string | null;
  isVisible: boolean;
  isFeatured: boolean;
  sortOrder: number;
  bookCount?: number;
  volumes?: any[];
}

export interface HomepageSectionConfig {
  id: string;
  title: string;
  visible: boolean;
  order: number;
}

export interface SiteSettingsData {
  id: number;
  siteName: string;
  authorTitle: string;
  heroIntro: string;
  heroPrimaryCta: string;
  heroSecondaryCta: string;
  portraitUrl: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  contactLocation: string | null;
  socialLinksJson: string;
  footerText: string | null;
  sectionsConfigJson: string;
  defaultAllowReading: boolean;
  defaultAllowDownload: boolean;
  archivePublicEnabled: boolean;
  umamiWebsiteId: string | null;
  umamiScriptUrl: string | null;
}

export interface AuthorMilestone {
  year: string;
  title: string;
  description: string;
}

export interface AuthorProfileData {
  id: number;
  shortBio: string;
  fullBio: string;
  portraitUrl: string | null;
  literaryBackground: string | null;
  journalisticBackground: string | null;
  milestonesJson: string;
  achievementsJson: string;
  mediaGalleryJson: string;
}

export interface ArticleItem {
  id: number;
  slug: string;
  title: string;
  publicationName: string | null;
  publicationDate: string | null;
  body: string | null;
  scannedImageUrl: string | null;
  pdfUrl: string | null;
  externalSourceUrl: string | null;
  status: 'draft' | 'published';
  deletedAt: string | null;
  createdAt: string;
}

export interface AdminUserItem {
  id: number;
  uid: string;
  email: string;
  displayName: string | null;
  role: 'super_admin' | 'admin' | 'editor' | 'visitor';
  isActive: boolean;
  invitedBy: string | null;
  createdAt: string;
}

export interface AnalyticsReportData {
  summary: {
    uniqueVisitors: number;
    uniqueSessions: number;
    pageViews: number;
    bookDetailViews: number;
    readerOpens: number;
    downloadClicks: number;
    totalEvents: number;
  };
  dailyTrends: Array<{
    date: string;
    views: number;
    readerOpens: number;
    downloads: number;
    uniqueVisitors: number;
  }>;
  rankedBooks: Array<{
    bookId: number;
    title: string;
    views: number;
    readerOpens: number;
    downloads: number;
  }>;
  topPages: Array<{ label: string; count: number }>;
  devices: Array<{ label: string; count: number }>;
  referrers: Array<{ label: string; count: number }>;
  countries: Array<{ label: string; count: number }>;
}

export interface NewsletterSubscriberItem {
  id: number;
  email: string;
  name: string | null;
  status: 'active' | 'unsubscribed';
  sourcePath: string | null;
  createdAt: string;
  updatedAt: string;
}
