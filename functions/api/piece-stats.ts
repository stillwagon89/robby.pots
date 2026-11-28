// GET /api/piece-stats?days=30 with "Authorization: Bearer <STATS_KEY>".
// STATS_KEY is a password Robby sets in Cloudflare. Until it exists (and is at
// least 16 characters) nobody can read the numbers; counting still works.
import { TABLE_SQL, pacificDay } from "../lib/piece_stats";

interface Env {
  CERAMICS_DB: D1Database;
  STATS_KEY?: string;
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

async function same(a: string, b: string): Promise<boolean> {
  const hash = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  const [x, y] = await Promise.all([hash(a), hash(b)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.STATS_KEY || env.STATS_KEY.length < 16) return json({ error: "The stats password isn't set up yet." }, 503);
  if (!(await same(request.headers.get("Authorization") || "", `Bearer ${env.STATS_KEY}`))) return json({ error: "Wrong password." }, 401);

  const days = Math.min(Math.max(parseInt(new URL(request.url).searchParams.get("days") || "30", 10) || 30, 1), 365);
  const since = pacificDay(new Date(Date.now() - (days - 1) * 86400000));
  try {
    await env.CERAMICS_DB.prepare(TABLE_SQL).run();
    const { results } = await env.CERAMICS_DB.prepare(
      "SELECT day, piece_id, event, source, title, count FROM piece_stats WHERE day >= ?1 ORDER BY day"
    ).bind(since).all();
    return json({ since, rows: results });
  } catch (err) {
    console.error("piece stats failed", err);
    return json({ error: "Couldn't read the numbers. Try again." }, 500);
  }
};
