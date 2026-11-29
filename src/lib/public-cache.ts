import crypto from 'crypto';
import { getPublicBootstrapData } from '../db/repository.ts';

/**
 * Serialized public bootstrap cache.
 *
 * Design notes:
 * - The bootstrap payload is expensive to build (several joins + JS enrichment)
 *   and is identical for every anonymous visitor, so it is cached for 60 s.
 * - Concurrent cache misses share ONE in-flight refresh (coalescing) instead of
 *   each hitting the database.
 * - Every successful admin mutation invalidates the cache centrally.
 * - A refresh that started BEFORE an invalidation must never repopulate the
 *   cache with pre-mutation data, so each refresh captures the current
 *   generation and only stores its result when the generation is unchanged.
 */

export const PUBLIC_BOOTSTRAP_TTL_MS = 60_000;

export type PublicBootstrapData = Awaited<ReturnType<typeof getPublicBootstrapData>>;

export interface PublicBootstrapSnapshot {
  data: PublicBootstrapData;
  json: string;
  etag: string;
}

interface CacheEntry {
  snapshot: PublicBootstrapSnapshot;
  expiresAt: number;
}

let cachedEntry: CacheEntry | null = null;
let inflightRefresh: Promise<PublicBootstrapSnapshot> | null = null;
let generation = 0;

function weakEtagFor(body: string): string {
  const hash = crypto.createHash('sha1').update(body).digest('base64').replace(/=+$/, '');
  return `W/"${hash}"`;
}

function buildSnapshot(data: PublicBootstrapData): PublicBootstrapSnapshot {
  const json = JSON.stringify(data);
  return { data, json, etag: weakEtagFor(json) };
}

export function weakEtag(body: string): string {
  return weakEtagFor(body);
}

/**
 * Drops the cached payload and aborts any in-flight refresh from repopulating
 * it afterwards. Must be called after every admin mutation (books, categories,
 * series, settings, author profile, articles, imports, restores, deletes...).
 */
export function invalidatePublicBootstrapCache(): void {
  generation += 1;
  cachedEntry = null;
  inflightRefresh = null;
}

async function refreshSnapshot(): Promise<PublicBootstrapSnapshot> {
  // Retry once when an invalidation lands while the refresh query is running,
  // so callers never receive data that was already known to be stale.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const startGeneration = generation;
    const data = await getPublicBootstrapData();
    const snapshot = buildSnapshot(data);
    if (generation === startGeneration) {
      cachedEntry = { snapshot, expiresAt: Date.now() + PUBLIC_BOOTSTRAP_TTL_MS };
      return snapshot;
    }
  }
  // The generation kept changing under us; serve a fresh read but do not cache
  // it, so the next request starts from a clean slate.
  return buildSnapshot(await getPublicBootstrapData());
}

export async function getPublicBootstrapSnapshot(): Promise<PublicBootstrapSnapshot> {
  const now = Date.now();
  if (cachedEntry && cachedEntry.expiresAt > now) {
    return cachedEntry.snapshot;
  }
  if (inflightRefresh) {
    return inflightRefresh;
  }

  const refresh: Promise<PublicBootstrapSnapshot> = refreshSnapshot().finally(() => {
    if (inflightRefresh === refresh) {
      inflightRefresh = null;
    }
  });
  inflightRefresh = refresh;
  return refresh;
}

/** Parsed bootstrap data (used by the sitemap) backed by the same 60 s cache. */
export async function getCachedPublicBootstrapData(): Promise<PublicBootstrapData> {
  const snapshot = await getPublicBootstrapSnapshot();
  return snapshot.data;
}
