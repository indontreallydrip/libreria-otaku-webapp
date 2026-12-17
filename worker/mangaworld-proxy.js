// ════════════════════════════════════════════════════════════════
// Libreria Otaku — proxy MangaWorld per Cloudflare Workers (piano free)
//
// Scopo: dare al frontend statico (GitHub Pages) dati puliti in JSON
// su manga/capitoli/pagine di mangaworld.me, e fare da proxy per le
// immagini (il browser non può leggere mangaworld.me direttamente per
// via del CORS). Nessuna persistenza qui: progresso e libreria restano
// nel browser dell'utente (localStorage), questo worker è stateless.
//
// Selettori verificati a mano sull'HTML reale di mangaworld.me il
// 2026-12-17 (vedi CLAUDE.md). Se mangaworld.me rifà la grafica (come
// con la PR #928 di Aidoku a novembre 2026), questo file va aggiornato
// qui — stesso tipo di rischio che correva la fonte Aidoku, solo che
// qui tocca a noi, non alla community.
//
// Deploy: incolla questo file nella dashboard Cloudflare Workers
// (Workers & Pages → Create → Hello World → Edit code), nessun
// pacchetto npm richiesto. Vedi webapp/DEPLOY.md.
// ════════════════════════════════════════════════════════════════

const ORIGIN = "https://www.mangaworld.me";
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";

// Host reali consentiti per il proxy immagini — nessun altro dominio,
// per non trasformare questo worker in un proxy aperto usabile da terzi.
const ALLOWED_IMAGE_HOSTS = new Set(["cdn.mangaworld.me", "www.mangaworld.me"]);

function corsHeaders(extra = {}) {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    ...extra,
  };
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: corsHeaders({ "Content-Type": "application/json; charset=utf-8" }),
  });
}

function err(message, status = 502) {
  return json({ error: message }, status);
}

async function fetchHTML(path) {
  const url = path.startsWith("http") ? path : `${ORIGIN}/${path.replace(/^\/+/, "")}`;
  const r = await fetch(url, {
    headers: { "User-Agent": UA, "Accept-Language": "it-IT,it;q=0.9" },
    cf: { cacheTtl: 300, cacheEverything: true },
  });
  if (!r.ok) throw new Error(`mangaworld ${r.status} su ${url}`);
  return r.text();
}

// ── Helpers di estrazione (regex mirate, HTML reale verificato) ──

function decodeEntities(s) {
  if (!s) return s;
  return s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .trim();
}

function stripTags(s) {
  return decodeEntities((s || "").replace(/<[^>]+>/g, ""));
}

function toRelativePath(url) {
  // Da URL assoluto mangaworld a path relativo usato come "id" nelle nostre API
  // es. "https://www.mangaworld.me/manga/941/hagane-no-renkinjutsushi" -> "manga/941/hagane-no-renkinjutsushi"
  return url.replace(/^https?:\/\/(www\.)?mangaworld\.me\//, "").replace(/\/+$/, "");
}

function parseSearchResults(html) {
  const results = [];
  const cardRe = /<article class="card archive-card">([\s\S]*?)<\/article>/g;
  let m;
  while ((m = cardRe.exec(html))) {
    const block = m[1];
    const linkMatch = block.match(/<a class="card-cover" href="([^"]+)"[^>]*title="([^"]+)"/);
    if (!linkMatch) continue;
    const imgMatch = block.match(/<img src="([^"]+)"/);
    const statusMatch = block.match(/class="status"[^>]*>([^<]+)</);
    const ratingMatch = block.match(/rating-chip[^>]*>[\s\S]*?<strong>([^<]+)<\/strong>/);
    results.push({
      id: toRelativePath(linkMatch[1]),
      title: decodeEntities(linkMatch[2]),
      cover: imgMatch ? imgMatch[1].split("?")[0] : null,
      status: statusMatch ? decodeEntities(statusMatch[1]) : null,
      rating: ratingMatch ? ratingMatch[1].trim() : null,
    });
  }
  return results;
}

function parseMangaDetail(html, id) {
  const titleMatch = html.match(/<h1 class="manga-title[^"]*">([^<]+)<\/h1>/);
  const coverMatch = html.match(/class="manga-cover">\s*<img src="([^"]+)"/);
  const plotMatch = html.match(/<p class="manga-plot">([\s\S]*?)<\/p>/);

  const factsBlockMatch = html.match(/class="fact-list manga-facts">([\s\S]*?)<\/dl>/);
  const facts = {};
  if (factsBlockMatch) {
    const factRe = /<dt>([^<]+):<\/dt>\s*<dd>([\s\S]*?)<\/dd>/g;
    let fm;
    while ((fm = factRe.exec(factsBlockMatch[1]))) {
      facts[decodeEntities(fm[1]).toLowerCase()] = stripTags(fm[2]);
    }
  }

  const genres = [...html.matchAll(/<meta property="og:type" content="([^"]+)">/g)]
    .map((g) => g[1])
    .filter((g) => g && g !== "website" && g !== "article");

  const chapters = [];
  const chRe = /<li class="ch-row"[^>]*data-chapter="([^"]*)"[^>]*>\s*<a class="ch" href="([^"]+)"[^>]*>\s*<span class="ch-label"><span class="ch-name">([^<]+)<\/span><\/span>\s*<span class="ch-date">([^<]*)<\/span>/g;
  let cm;
  while ((cm = chRe.exec(html))) {
    const name = decodeEntities(cm[3]);
    const numMatch = name.match(/([\d.]+)/);
    chapters.push({
      id: toRelativePath(cm[2]),
      sourceChapterId: cm[1] || null,
      name,
      number: numMatch ? parseFloat(numMatch[1]) : null,
      date: decodeEntities(cm[4]),
    });
  }
  // L'ordine nel sito è dal più recente al più vecchio: lo esponiamo invariato,
  // il frontend decide come ordinarlo.

  return {
    id,
    title: titleMatch ? decodeEntities(titleMatch[1]) : null,
    cover: coverMatch ? coverMatch[1].split("?")[0] : null,
    description: plotMatch ? stripTags(plotMatch[1]) : "",
    author: facts["autore"] || null,
    status: facts["stato"] || null,
    year: facts["anno di uscita"] || null,
    genres,
    chapterCount: chapters.length,
    chapters,
  };
}

function parseChapterPages(html) {
  const pages = [];
  const imgRe = /<img class="reader-page" src="([^"]+)"/g;
  let m;
  while ((m = imgRe.exec(html))) pages.push(m[1]);
  return pages;
}

// ── Routing ──

async function handleSearch(url) {
  const q = url.searchParams.get("q") || "";
  if (!q.trim()) return json({ results: [] });
  const html = await fetchHTML(`archive?keyword=${encodeURIComponent(q)}`);
  return json({ results: parseSearchResults(html) });
}

async function handleManga(url) {
  const path = url.searchParams.get("path");
  if (!path) return err("manca ?path=", 400);
  const html = await fetchHTML(path);
  return json(parseMangaDetail(html, path));
}

async function handleChapter(url) {
  const path = url.searchParams.get("path");
  if (!path) return err("manca ?path=", 400);
  const html = await fetchHTML(path);
  const pages = parseChapterPages(html);
  // Riscriviamo ogni pagina sul nostro /img per bypassare hotlink/CORS lato cdn.
  const proxied = pages.map((p) => `/img?u=${encodeURIComponent(p)}`);
  return json({ id: path, pageCount: pages.length, pages: proxied });
}

async function handleImageProxy(url, request) {
  const target = url.searchParams.get("u");
  if (!target) return err("manca ?u=", 400);
  let parsed;
  try {
    parsed = new URL(target);
  } catch {
    return err("url non valido", 400);
  }
  if (!ALLOWED_IMAGE_HOSTS.has(parsed.hostname)) {
    return err("host non consentito", 403);
  }
  const r = await fetch(parsed.toString(), {
    headers: { "User-Agent": UA, Referer: `${ORIGIN}/` },
    cf: { cacheTtl: 86400, cacheEverything: true },
  });
  if (!r.ok) return err(`immagine ${r.status}`, 502);
  const headers = corsHeaders({
    "Content-Type": r.headers.get("Content-Type") || "image/jpeg",
    "Cache-Control": "public, max-age=86400",
  });
  return new Response(r.body, { status: 200, headers });
}

export default {
  async fetch(request) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders() });
    }

    try {
      if (url.pathname === "/api/search") return await handleSearch(url);
      if (url.pathname === "/api/manga") return await handleManga(url);
      if (url.pathname === "/api/chapter") return await handleChapter(url);
      if (url.pathname === "/img") return await handleImageProxy(url, request);
      if (url.pathname === "/" || url.pathname === "/health") {
        return json({ ok: true, service: "libreria-otaku-mangaworld-proxy" });
      }
      return err("rotta sconosciuta", 404);
    } catch (e) {
      return err(e.message || "errore interno", 502);
    }
  },
};
