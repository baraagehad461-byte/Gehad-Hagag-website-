import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  role: text('role').notNull().default('visitor'), // 'super_admin' | 'admin' | 'editor' | 'visitor'
  isActive: boolean('is_active').notNull().default(true),
  invitedBy: text('invited_by'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const adminInvitations = pgTable('admin_invitations', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  role: text('role').notNull().default('editor'), // 'super_admin' | 'admin' | 'editor'
  invitedByEmail: text('invited_by_email'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const books = pgTable('books', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  subtitle: text('subtitle'),
  shortDescription: text('short_description'),
  fullDescription: text('full_description'),
  publicationYear: integer('publication_year'),
  publisher: text('publisher'),
  pageCount: integer('page_count'),
  isbn: text('isbn'),
  keywords: text('keywords'),
  seoTitle: text('seo_title'),
  seoDescription: text('seo_description'),
  status: text('status').notNull().default('draft'), // 'draft' | 'published' | 'archived'
  isFeatured: boolean('is_featured').notNull().default(false),
  featuredPriority: integer('featured_priority').notNull().default(0),
  allowReading: boolean('allow_reading').notNull().default(true),
  allowDownload: boolean('allow_download').notNull().default(true),
  coverUrl: text('cover_url'),
  pdfFileId: integer('pdf_file_id'),
  viewCount: integer('view_count').notNull().default(0),
  readerOpenCount: integer('reader_open_count').notNull().default(0),
  downloadCount: integer('download_count').notNull().default(0),
  deletedAt: timestamp('deleted_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const bookFiles = pgTable('book_files', {
  id: serial('id').primaryKey(),
  bookId: integer('book_id'),
  fileType: text('file_type').notNull(), // 'pdf' | 'cover' | 'archive'
  originalName: text('original_name').notNull(),
  storageKey: text('storage_key').notNull(),
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  uploadedByUid: text('uploaded_by_uid'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const categories = pgTable('categories', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  description: text('description'),
  parentId: integer('parent_id'),
  sortOrder: integer('sort_order').notNull().default(0),
  isVisible: boolean('is_visible').notNull().default(true),
  isArchived: boolean('is_archived').notNull().default(false),
  iconName: text('icon_name'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const bookCategories = pgTable('book_categories', {
  id: serial('id').primaryKey(),
  bookId: integer('book_id')
    .references(() => books.id)
    .notNull(),
  categoryId: integer('category_id')
    .references(() => categories.id)
    .notNull(),
});

export const series = pgTable('series', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  description: text('description'),
  coverUrl: text('cover_url'),
  isVisible: boolean('is_visible').notNull().default(true),
  isFeatured: boolean('is_featured').notNull().default(false),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const seriesBooks = pgTable('series_books', {
  id: serial('id').primaryKey(),
  seriesId: integer('series_id')
    .references(() => series.id)
    .notNull(),
  bookId: integer('book_id')
    .references(() => books.id)
    .notNull(),
  volumeNumber: integer('volume_number').notNull().default(1),
});

export const siteSettings = pgTable('site_settings', {
  id: serial('id').primaryKey(),
  siteName: text('site_name').notNull().default('الكاتب جهاد حجاج'),
  authorTitle: text('author_title').notNull().default('كاتب صحفي ومؤلف'),
  heroIntro: text('hero_intro').notNull(),
  heroPrimaryCta: text('hero_primary_cta').notNull().default('استكشف المؤلفات'),
  heroSecondaryCta: text('hero_secondary_cta').notNull().default('عن الكاتب'),
  portraitUrl: text('portrait_url'),
  contactEmail: text('contact_email'),
  contactPhone: text('contact_phone'),
  contactLocation: text('contact_location'),
  socialLinksJson: text('social_links_json').notNull().default('{}'),
  footerText: text('footer_text'),
  sectionsConfigJson: text('sections_config_json').notNull(),
  defaultAllowReading: boolean('default_allow_reading').notNull().default(true),
  defaultAllowDownload: boolean('default_allow_download').notNull().default(true),
  archivePublicEnabled: boolean('archive_public_enabled').notNull().default(false),
  umamiWebsiteId: text('umami_website_id'),
  umamiScriptUrl: text('umami_script_url'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const authorProfile = pgTable('author_profile', {
  id: serial('id').primaryKey(),
  shortBio: text('short_bio').notNull(),
  fullBio: text('full_bio').notNull(),
  portraitUrl: text('portrait_url'),
  literaryBackground: text('literary_background'),
  journalisticBackground: text('journalistic_background'),
  milestonesJson: text('milestones_json').notNull().default('[]'),
  achievementsJson: text('achievements_json').notNull().default('[]'),
  mediaGalleryJson: text('media_gallery_json').notNull().default('[]'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const articles = pgTable('articles', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  publicationName: text('publication_name'),
  publicationDate: text('publication_date'),
  body: text('body'),
  scannedImageUrl: text('scanned_image_url'),
  pdfUrl: text('pdf_url'),
  externalSourceUrl: text('external_source_url'),
  status: text('status').notNull().default('draft'), // 'draft' | 'published'
  deletedAt: timestamp('deleted_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const analyticsEvents = pgTable('analytics_events', {
  id: serial('id').primaryKey(),
  eventType: text('event_type').notNull(), // 'page_view' | 'book_view' | 'reader_open' | 'book_download'
  path: text('path'),
  bookId: integer('book_id'),
  categoryId: integer('category_id'),
  seriesId: integer('series_id'),
  sessionId: text('session_id'),
  visitorHash: text('visitor_hash'),
  referrer: text('referrer'),
  deviceType: text('device_type'),
  country: text('country'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  actorUid: text('actor_uid'),
  actorEmail: text('actor_email'),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id'),
  details: text('details'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const slugRedirects = pgTable('slug_redirects', {
  id: serial('id').primaryKey(),
  entityType: text('entity_type').notNull(), // 'book' | 'category' | 'series'
  oldSlug: text('old_slug').notNull(),
  newSlug: text('new_slug').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const newsletterSubscribers = pgTable('newsletter_subscribers', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  name: text('name'),
  status: text('status').notNull().default('active'), // 'active' | 'unsubscribed'
  sourcePath: text('source_path'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const booksRelations = relations(books, ({ many }) => ({
  bookCategories: many(bookCategories),
  seriesBooks: many(seriesBooks),
}));

export const categoriesRelations = relations(categories, ({ many }) => ({
  bookCategories: many(bookCategories),
}));

export const bookCategoriesRelations = relations(bookCategories, ({ one }) => ({
  book: one(books, {
    fields: [bookCategories.bookId],
    references: [books.id],
  }),
  category: one(categories, {
    fields: [bookCategories.categoryId],
    references: [categories.id],
  }),
}));

export const seriesRelations = relations(series, ({ many }) => ({
  seriesBooks: many(seriesBooks),
}));

export const seriesBooksRelations = relations(seriesBooks, ({ one }) => ({
  series: one(series, {
    fields: [seriesBooks.seriesId],
    references: [series.id],
  }),
  book: one(books, {
    fields: [seriesBooks.bookId],
    references: [books.id],
  }),
}));
