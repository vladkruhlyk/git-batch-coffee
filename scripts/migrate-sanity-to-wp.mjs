#!/usr/bin/env node
/**
 * One-off: copy all content from Sanity into WordPress (BATCH Headless
 * plugin's /batch/v1/import endpoint). Idempotent — re-running updates the
 * same WordPress posts (matched by the original Sanity _id) and re-uses
 * already-downloaded images.
 *
 *   node scripts/migrate-sanity-to-wp.mjs            # everything
 *   node scripts/migrate-sanity-to-wp.mjs product    # one type only
 *
 * Reads NEXT_PUBLIC_SANITY_PROJECT_ID / _DATASET and WP_URL / WP_USER /
 * WP_APP_PASSWORD from .env.local.
 */

import { readFileSync } from "node:fs";

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split("\n")
    .map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/))
    .filter(Boolean)
    .map(([, k, v]) => [k, v.trim().replace(/^"(.*)"$/, "$1")]),
);

const SANITY = `https://${env.NEXT_PUBLIC_SANITY_PROJECT_ID}.api.sanity.io/v2024-11-01/data/query/${env.NEXT_PUBLIC_SANITY_DATASET}`;
const WP = env.WP_URL.replace(/\/$/, "");
const AUTH =
  "Basic " +
  Buffer.from(`${env.WP_USER}:${env.WP_APP_PASSWORD}`).toString("base64");

const only = process.argv[2];

async function groq(query) {
  const res = await fetch(`${SANITY}?query=${encodeURIComponent(query)}`);
  if (!res.ok) throw new Error(`Sanity ${res.status}: ${await res.text()}`);
  return (await res.json()).result;
}

async function wpImport(payload) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`${WP}/wp-json/batch/v1/import`, {
      method: "POST",
      headers: { Authorization: AUTH, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const text = await res.text();
    if (res.ok) return JSON.parse(text);
    if (attempt >= 3) throw new Error(`WP ${res.status}: ${text.slice(0, 300)}`);
    await new Promise((r) => setTimeout(r, 1500 * attempt));
  }
}

const img = (i) => (i?.url ? { __image: i.url, alt: i.alt ?? undefined } : null);
const status = (visible) => (visible === false ? "draft" : "publish");
const nz = (v) => (v === undefined ? null : v);

// --- Portable Text → HTML (journal bodies) --------------------------------
const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
function spans(block) {
  return (block.children ?? [])
    .map((c) => {
      let t = esc(c.text);
      for (const m of c.marks ?? []) {
        if (m === "strong") t = `<strong>${t}</strong>`;
        else if (m === "em") t = `<em>${t}</em>`;
        else {
          const def = (block.markDefs ?? []).find((d) => d._key === m);
          if (def?.href) t = `<a href="${esc(def.href)}">${t}</a>`;
        }
      }
      return t;
    })
    .join("");
}
function ptToHtml(body = []) {
  const out = [];
  let list = null; // { tag, items }
  const flush = () => {
    if (list) out.push(`<${list.tag}>${list.items.map((i) => `<li>${i}</li>`).join("")}</${list.tag}>`);
    list = null;
  };
  for (const b of body) {
    if (b._type === "image") {
      flush();
      const cap = b.caption ? `<figcaption>${esc(b.caption)}</figcaption>` : "";
      out.push(`<figure>${b.url ? `<img src="${esc(b.url)}" alt="${esc(b.alt)}">` : ""}${cap}</figure>`);
      continue;
    }
    if (b._type !== "block") continue;
    if (b.listItem) {
      const tag = b.listItem === "number" ? "ol" : "ul";
      if (!list || list.tag !== tag) {
        flush();
        list = { tag, items: [] };
      }
      list.items.push(spans(b));
      continue;
    }
    flush();
    const html = spans(b);
    if (b.style === "h2") out.push(`<h2>${html}</h2>`);
    else if (b.style === "blockquote") out.push(`<blockquote><p>${html}</p></blockquote>`);
    else out.push(`<p>${html}</p>`);
  }
  flush();
  return out.join("\n");
}

// --- Migrators -------------------------------------------------------------
const migrators = {
  async product() {
    const rows = await groq(`*[_type=="product"] | order(name asc){
      _id, name, "slug": slug.current, category, shortDescription, story, badge, inStock,
      origin, country, region, process, altitude, varietal, farm, harvest,
      notes, meters, roasts, grinds,
      weights[]{ label, grams, price, wholesalePrice },
      brewing[]{ method, ratio, grind, waterTemp, time, tip },
      "gallery": gallery[]{ "url": asset->url, alt },
      fallbackGradient
    }`);
    for (const p of rows) {
      const r = await wpImport({
        post_type: "batch_product",
        sanity_id: p._id,
        title: p.name,
        slug: p.slug,
        status: "publish",
        fields: {
          category: p.category,
          shortDescription: p.shortDescription ?? "",
          story: p.story ?? "",
          badge: p.badge ?? "",
          inStock: p.inStock === false ? 0 : 1,
          weights: (p.weights ?? []).map((w) => ({
            label: w.label,
            grams: w.grams,
            price: w.price,
            wholesalePrice: nz(w.wholesalePrice) ?? "",
          })),
          origin: p.origin ?? "",
          country: p.country ?? "",
          region: p.region ?? "",
          process: p.process ?? "",
          altitude: p.altitude ?? "",
          varietal: p.varietal ?? "",
          farm: p.farm ?? "",
          harvest: p.harvest ?? "",
          notes: (p.notes ?? []).join("\n"),
          acidity: p.meters?.acidity ?? "",
          sweetness: p.meters?.sweetness ?? "",
          bitterness: p.meters?.bitterness ?? "",
          roasts: p.roasts ?? [],
          grinds: (p.grinds ?? []).filter(Boolean),
          brewing: (p.brewing ?? []).map((b) => ({
            method: b.method,
            ratio: b.ratio ?? "",
            grind: b.grind ?? "",
            waterTemp: nz(b.waterTemp) ?? "",
            time: b.time ?? "",
            tip: b.tip ?? "",
          })),
          gallery: (p.gallery ?? []).filter((g) => g?.url).map((g) => ({ image: img(g) })),
          fallbackGradient: p.fallbackGradient ?? "",
        },
      });
      console.log(`  product  ${p.slug} → #${r.id}${r.skipped?.length ? ` (skipped: ${r.skipped})` : ""}`);
    }
    return rows.length;
  },

  async banner() {
    const rows = await groq(`*[_type=="banner"] | order(order asc){
      _id, "slug": slug.current, kicker, titleLine1, titleLine2, copy,
      ctaLabel, ctaHref, secondaryLabel, secondaryHref, badge, markTint, fallbackBg,
      "image": image{ "url": asset->url, alt }, visible, order
    }`);
    for (const b of rows) {
      const r = await wpImport({
        post_type: "batch_banner",
        sanity_id: b._id,
        title: b.titleLine1 || b.slug,
        slug: b.slug,
        status: status(b.visible),
        menu_order: b.order ?? 0,
        featured: img(b.image),
        fields: {
          kicker: b.kicker ?? "",
          titleLine1: b.titleLine1 ?? "",
          titleLine2: b.titleLine2 ?? "",
          copy: b.copy ?? "",
          ctaLabel: b.ctaLabel ?? "",
          ctaHref: b.ctaHref ?? "",
          secondaryLabel: b.secondaryLabel ?? "",
          secondaryHref: b.secondaryHref ?? "",
          bannerBadge: b.badge ?? "",
          markTint: b.markTint ?? "",
          fallbackBg: b.fallbackBg ?? "",
        },
      });
      console.log(`  banner   ${b.slug} → #${r.id}`);
    }
    return rows.length;
  },

  async category() {
    const rows = await groq(`*[_type=="category"] | order(order asc){
      _id, title, href, gradient, "image": image{ "url": asset->url }, visible, order
    }`);
    for (const c of rows) {
      const r = await wpImport({
        post_type: "batch_category",
        sanity_id: c._id,
        title: c.title,
        slug: c.title,
        status: status(c.visible),
        menu_order: c.order ?? 0,
        featured: img(c.image),
        fields: { href: c.href ?? "", gradient: c.gradient ?? "" },
      });
      console.log(`  category ${c.title} → #${r.id}`);
    }
    return rows.length;
  },

  async brewGuide() {
    const rows = await groq(`*[_type=="brewGuide"] | order(order asc){
      _id, name, "slug": slug.current, tagline, intro, ratio, grind, waterTemp, totalTime,
      gradient, "image": image{ "url": asset->url }, steps[]{ time, title, body }, tips, order
    }`);
    for (const g of rows) {
      const r = await wpImport({
        post_type: "batch_brew_guide",
        sanity_id: g._id,
        title: g.name,
        slug: g.slug,
        status: "publish",
        menu_order: g.order ?? 0,
        featured: img(g.image),
        fields: {
          tagline: g.tagline ?? "",
          intro: g.intro ?? "",
          ratio: g.ratio ?? "",
          grind: g.grind ?? "",
          waterTemp: g.waterTemp ?? "",
          totalTime: g.totalTime ?? "",
          guideGradient: g.gradient ?? "",
          steps: (g.steps ?? []).map((s) => ({ time: s.time ?? "", title: s.title, body: s.body ?? "" })),
          tips: (g.tips ?? []).map((t) => ({ text: t })),
        },
      });
      console.log(`  guide    ${g.slug} → #${r.id}`);
    }
    return rows.length;
  },

  async teamMember() {
    const rows = await groq(`*[_type=="teamMember"] | order(order asc){
      _id, name, role, "photo": photo{ "url": asset->url }, visible, order
    }`);
    for (const t of rows) {
      const r = await wpImport({
        post_type: "batch_team",
        sanity_id: t._id,
        title: t.name,
        slug: t.name,
        status: status(t.visible),
        menu_order: t.order ?? 0,
        featured: img(t.photo),
        fields: { role: t.role ?? "" },
      });
      console.log(`  team     ${t.name} → #${r.id}`);
    }
    return rows.length;
  },

  async journalPost() {
    const rows = await groq(`*[_type=="journalPost"] | order(publishedAt asc){
      _id, title, "slug": slug.current, category, excerpt, publishedAt, readTime, author,
      coverGradient, "coverImage": coverImage{ "url": asset->url, alt },
      body[]{ ..., _type == "image" => { "url": asset->url } },
      "related": related[]->slug.current
    }`);
    // Pass 1: create every post. Pass 2: link "related" once all exist.
    for (const pass of [1, 2]) {
      for (const j of rows) {
        const r = await wpImport({
          post_type: "post",
          sanity_id: j._id,
          title: j.title,
          slug: j.slug,
          status: "publish",
          date: j.publishedAt,
          excerpt: j.excerpt ?? "",
          content: ptToHtml(j.body),
          featured: img(j.coverImage),
          fields: {
            journalCategory: j.category ?? "",
            readTime: j.readTime ?? "",
            author: j.author ?? "",
            coverGradient: j.coverGradient ?? "",
            ...(pass === 2 ? { related: { __slugs: (j.related ?? []).filter(Boolean) } } : {}),
          },
        });
        if (pass === 2) console.log(`  journal  ${j.slug} → #${r.id}`);
      }
    }
    return rows.length;
  },

  async promoCode() {
    const rows = await groq(`*[_type=="promoCode"]{
      _id, code, discountType, discountValue, active, startsAt, expiresAt, minSubtotal, note
    }`);
    const wpDate = (iso) =>
      iso ? new Date(iso).toISOString().slice(0, 19).replace("T", " ") : "";
    for (const p of rows) {
      const r = await wpImport({
        post_type: "batch_promo",
        sanity_id: p._id,
        title: String(p.code ?? "").toUpperCase(),
        slug: p.code,
        status: "publish",
        fields: {
          discountType: p.discountType ?? "percent",
          discountValue: p.discountValue ?? 0,
          active: p.active === false ? 0 : 1,
          startsAt: wpDate(p.startsAt),
          expiresAt: wpDate(p.expiresAt),
          minSubtotal: nz(p.minSubtotal) ?? "",
          note: p.note ?? "",
        },
      });
      console.log(`  promo    ${p.code} → #${r.id}`);
    }
    return rows.length;
  },

  async siteSettings() {
    const s = await groq(`*[_type=="siteSettings"][0]{
      title, description, contactPhone, contactEmail, address, hours,
      instagram, telegram, facebook, promoBarText,
      "logoBlack": logoBlack{ "url": asset->url }, "logoWhite": logoWhite{ "url": asset->url },
      "favicon": favicon{ "url": asset->url }, "ogImage": ogImage{ "url": asset->url },
      "visitPhoto": visitPhoto{ "url": asset->url }
    }`);
    if (!s) return 0;
    await wpImport({
      option: true,
      fields: {
        siteTitle: s.title ?? "",
        siteDescription: s.description ?? "",
        contactPhone: s.contactPhone ?? "",
        contactEmail: s.contactEmail ?? "",
        address: s.address ?? "",
        hours: s.hours ?? "",
        instagram: s.instagram ?? "",
        telegram: s.telegram ?? "",
        facebook: s.facebook ?? "",
        promoBarText: s.promoBarText ?? "",
        logoBlack: img(s.logoBlack),
        logoWhite: img(s.logoWhite),
        favicon: img(s.favicon),
        ogImage: img(s.ogImage),
        visitPhoto: img(s.visitPhoto),
      },
    });
    console.log("  settings ✓");
    return 1;
  },
};

const order = ["siteSettings", "category", "banner", "teamMember", "brewGuide", "journalPost", "promoCode", "product"];
for (const type of order) {
  if (only && only !== type) continue;
  console.log(`→ ${type}`);
  const n = await migrators[type]();
  console.log(`  ${n} done`);
}
console.log("Migration finished.");
