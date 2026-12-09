/**
 * Server-side fetchers — read content from the WordPress admin and map it
 * through adapters so callers get typed view models.
 *
 * Every read is cached under a tag (the content type, plus `type:slug` for
 * single documents). Saving in WordPress pings /api/revalidate, which
 * purges exactly those tags, so edits go live within seconds.
 */

import { wpGet } from "./wp";
import {
  adaptBanner,
  adaptBrewGuide,
  adaptCategory,
  adaptJournalPost,
  adaptProduct,
  adaptSiteSettings,
  adaptTeamMember,
  type RawBanner,
  type RawBrewGuide,
  type RawCategory,
  type RawJournalPost,
  type RawProduct,
  type RawSiteSettings,
  type RawTeamMember,
} from "./adapters";

const seg = (slug: string) => encodeURIComponent(slug);

/** Raw product rows — also served to client components via /api/catalog. */
export function fetchRawProducts() {
  return wpGet<RawProduct[]>("/products", { tags: ["product"] });
}

export async function fetchProducts() {
  return (await fetchRawProducts()).map(adaptProduct);
}

/** Single product — picked from the cached catalog rather than a separate
 *  request, so 59 product pages cost WordPress one call, not 59. */
export async function fetchProductBySlug(slug: string) {
  const raw = (await fetchRawProducts()).find((p) => p.slug === slug);
  return raw ? adaptProduct(raw) : null;
}

export async function fetchBanners() {
  return (await wpGet<RawBanner[]>("/banners", { tags: ["banner"] })).map(
    adaptBanner,
  );
}

export async function fetchCategories() {
  return (
    await wpGet<RawCategory[]>("/categories", { tags: ["category"] })
  ).map(adaptCategory);
}

function fetchRawBrewGuides() {
  return wpGet<RawBrewGuide[]>("/brew-guides", { tags: ["brewGuide"] });
}

export async function fetchBrewGuides() {
  return (await fetchRawBrewGuides()).map(adaptBrewGuide);
}

export async function fetchBrewGuideBySlug(slug: string) {
  const raw = (await fetchRawBrewGuides()).find((g) => g.slug === slug);
  return raw ? adaptBrewGuide(raw) : null;
}

export async function fetchJournalPosts() {
  return (
    await wpGet<RawJournalPost[]>("/journal", { tags: ["journalPost"] })
  ).map(adaptJournalPost);
}

export async function fetchJournalPostBySlug(slug: string) {
  const raw = await wpGet<RawJournalPost | null>(`/journal/${seg(slug)}`, {
    tags: ["journalPost", `journalPost:${slug}`],
  });
  return raw ? adaptJournalPost(raw) : null;
}

export async function fetchTeamMembers() {
  return (
    await wpGet<RawTeamMember[]>("/team", { tags: ["teamMember"] })
  ).map(adaptTeamMember);
}

export async function fetchSiteSettings() {
  const raw = await wpGet<RawSiteSettings | null>("/settings", {
    tags: ["siteSettings"],
  });
  return adaptSiteSettings(raw);
}
