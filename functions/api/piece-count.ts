// POST /api/piece-count  {event: "view"|"buy"|"ask", id: <Square item id>, source}
// Adds one to today's total. Always answers 204: counting must never get in a
// shopper's way, and the reply tells a spammer nothing.
import { TABLE_SQL, pacificDay } from "../lib/piece_stats";

interface Env {
  CERAMICS_DB: D1Database;
  GALLERY_CACHE: KVNamespace;
}

const EVENTS = ["view", "buy", "ask"];
const SOURCES = ["instagram", "facebook", "google", "other_site", "direct"];
const BOTS = /bot|crawl|spider|headless|preview|facebookexternalhit/i;

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const done = () => new Response(null, { status: 204 });
  try {
    // Only this site's own pages may count.
    if (request.headers.get("Origin") !== new URL(request.url).origin) return done();
    if (BOTS.test(request.headers.get("User-Agent") || "")) return done();

    const raw = await request.text();
    if (raw.length > 500) return done();
    const body = JSON.parse(raw);
    const event = String(body.event);
    const id = String(body.id);
    const source = SOURCES.includes(body.source) ? String(body.source) : "direct";
    if (!EVENTS.includes(event) || !/^[A-Z0-9]{16,40}$/.test(id)) return done();

    // The title comes from the shop's own cached feed, never from the browser.
    // When the feed is cached, ids that aren't in it are ignored.
    const cached: any = await env.GALLERY_CACHE.get("gallery:v4", "json");
    const piece = cached?.pieces?.find((p: any) => p.id === id);
    if (cached?.pieces?.length && !piece) return done();

    const add = env.CERAMICS_DB.prepare(
      `INSERT INTO piece_stats (day, piece_id, event, source, title, count) VALUES (?1, ?2, ?3, ?4, ?5, 1)
       ON CONFLICT (day, piece_id, event, source) DO UPDATE SET count = count + 1,
         title = CASE WHEN excluded.title != '' THEN excluded.title ELSE title END`
    ).bind(pacificDay(new Date()), id, event, source, piece?.title || "");
    try {
      await add.run();
    } catch (err) {
      if (!String(err).includes("no such table")) throw err;
      await env.CERAMICS_DB.prepare(TABLE_SQL).run();
      await add.run();
    }
  } catch (err) {
    console.error("piece count failed", err);
  }
  return done();
};
