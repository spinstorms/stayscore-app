import { DurableObject } from 'cloudflare:workers';
import { AIRPORTS, ALL, fresh, SHARED, STALE } from './rules';

interface Env { BOARD: DurableObjectNamespace<BoardKeeper>; LIMIT: RateLimit }
const FROM = 'https://yfupehkygkkccybefuam.supabase.co/functions/v1/airport-board';
const head = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' };
const json = (body: unknown, status = 200, age = 0) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { ...head, 'Cache-Control': age ? `public, max-age=${age}` : 'no-store' } });

/** the last board of one airport. Nothing about who asks is kept */
export class BoardKeeper extends DurableObject<Env> {
  private asking: Promise<void> | null = null;
  async read(code: string): Promise<{ body: string; at: number } | null> {
    const had = await this.ctx.storage.get<{ body: string; at: number }>('b'), tried = (await this.ctx.storage.get<number>('t')) ?? 0, now = Date.now();
    // somebody else's look is on its way: wait for that one (two phones at once, and the second was told "not answering")
    if (this.asking) { if (!had) await this.asking; }
    else if (now - Math.max(had?.at ?? 0, tried) >= fresh(code) * 60_000) {
      this.asking = this.ask(code).finally(() => { this.asking = null; });
      await this.asking;
    }
    const b = await this.ctx.storage.get<{ body: string; at: number }>('b');
    return b && Date.now() - b.at < STALE * 60_000 ? b : null;
  }
  /** Sweden's looks come out of one allowance that people's own flights need too: boards may use up to 80 refreshes a day */
  async take(): Promise<boolean> {
    const day = new Date().toISOString().slice(0, 10), had = await this.ctx.storage.get<{ day: string; n: number }>('n'), n = had?.day === day ? had.n : 0;
    if (n >= 80) return false;
    await this.ctx.storage.put('n', { day, n: n + 1 });
    return true;
  }
  private async ask(code: string): Promise<void> {
    const at = Date.now();
    // a try that fails counts too: an airport that is down is not asked again and again. One minute, then it may be asked once more
    await this.ctx.storage.put('t', at - (fresh(code) - 1) * 60_000);
    if (SHARED.has(code) && !(await this.env.BOARD.get(this.env.BOARD.idFromName('_shared')).take())) return;
    try {
      const r = await fetch(`${FROM}?airport=${code}`, { signal: AbortSignal.timeout(20_000), headers: { 'User-Agent': 'StayOdds boards' } });
      const body = await r.text();
      if (r.ok && body.length < 120_000) await this.ctx.storage.put('b', { body, at });
    } catch { /* the last one stands */ }
  }
}

export default {
  async fetch(req, env): Promise<Response> {
    if (req.method !== 'GET') return json({ error: 'GET only' }, 405);
    const path = new URL(req.url).pathname;
    if (path === '/') return json({ airports: AIRPORTS }, 200, 3600);
    const code = /^\/([A-Z]{3})$/.exec(path)?.[1];
    if (!code || !ALL.has(code)) return json({ error: 'no board for this airport' }, 404, 3600);
    const { success } = await env.LIMIT.limit({ key: req.headers.get('cf-connecting-ip') ?? '' });
    if (!success) return json({ error: 'too many looks' }, 429);
    const b = await env.BOARD.get(env.BOARD.idFromName(code)).read(code);
    return b ? json(b.body, 200, 60) : json({ error: 'the airport does not answer' }, 503);
  },
} satisfies ExportedHandler<Env>;
