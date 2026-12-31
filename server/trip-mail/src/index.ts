// trip-mail: takes a forwarded booking email, seals it for one phone, and holds it until collected.
// Nothing from a mail is ever logged or stored in readable form. Keep it that way: no console calls.
import { decodePublicKey, hashHex, idFromAddress, idFromPublicKey, isId, isMailKey } from "./box";

export { MailBox } from "./mailbox";

const MAX_RAW = 10 * 1024 * 1024;
const MAX_POST = 1024;

const JSON_HEADERS = { "content-type": "application/json", "cache-control": "no-store" };
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: JSON_HEADERS });
const fail = (status: number, error: string) => json({ error }, status);
const REFUSED = { 404: "Unknown box", 401: "Wrong token" } as const;
/** 204, or the box's refusal. */
const done = (no: 404 | 401 | null) => (no ? fail(no, REFUSED[no]) : new Response(null, { status: 204 }));

/**
 * Counts calls per caller for a minute. The address is only used as a one-way code that changes every
 * day, and nothing of it is stored. An IPv6 home has many addresses, so its first half is used.
 */
async function tooMany(request: Request, limiter: RateLimit): Promise<boolean> {
  const ip = request.headers.get("cf-connecting-ip");
  if (!ip) return false;
  const home = ip.includes(":") ? ip.split("::")[0].split(":").slice(0, 4).join(":") : ip;
  const key = await hashHex(`${new Date().toISOString().slice(0, 10)} ${home}`);
  return !(await limiter.limit({ key })).success;
}

/** The body as text, or null once it passes the limit (whatever Content-Length claims). */
async function readSmall(request: Request, max: number): Promise<string | null> {
  if (Number(request.headers.get("content-length") ?? 0) > max) return null;
  if (!request.body) return "";
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  for await (const chunk of request.body as ReadableStream<Uint8Array>) {
    size += chunk.byteLength;
    if (size > max) return null;
    text += decoder.decode(chunk, { stream: true });
  }
  return text + decoder.decode();
}

async function createBox(request: Request, env: Env): Promise<Response> {
  const body = await readSmall(request, MAX_POST);
  if (body === null) return fail(413, "Too large");
  let input: { pub?: unknown; tokenHash?: unknown } | null;
  try {
    input = JSON.parse(body);
  } catch {
    return fail(400, "Not JSON");
  }
  const pub = decodePublicKey(input?.pub);
  const tokenHash = input?.tokenHash;
  if (!pub) return fail(400, "Bad pub");
  if (typeof tokenHash !== "string" || !/^[0-9a-f]{64}$/.test(tokenHash)) return fail(400, "Bad tokenHash");
  const id = await idFromPublicKey(pub);
  const ok = await env.BOX.getByName(id).open(input!.pub as string, tokenHash);
  return ok ? json({ id }) : fail(409, "Box belongs to another token");
}

async function handle(request: Request, env: Env): Promise<Response> {
  const parts = new URL(request.url).pathname.split("/").slice(1);
  const [area, id, k] = parts;
  const { method } = request;
  const creating = area === "box" && method === "POST";
  if (await tooMany(request, creating ? env.CREATE_LIMIT : env.OTHER_LIMIT)) return fail(429, "Slow down");

  if (area === "box" && parts.length === 1) {
    return method === "POST" ? createBox(request, env) : fail(405, "Method not allowed");
  }

  const wanted =
    area === "mail" && parts.length === 2 ? "GET"
    : area === "mail" && parts.length === 3 ? "DELETE"
    : area === "box" && parts.length === 2 ? "DELETE"
    : null;
  if (!wanted) return fail(404, "Not found");
  if (method !== wanted) return fail(405, "Method not allowed");

  if (!isId(id)) return fail(404, REFUSED[404]);
  const box = env.BOX.getByName(id);
  const token = /^Bearer ([^\s]{1,512})$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  const tokenHash = token ? await hashHex(token) : ""; // matches no box

  if (method === "GET") {
    const mails = await box.collect(tokenHash);
    return typeof mails === "number" ? done(mails) : new Response(mails, { headers: JSON_HEADERS });
  }
  if (area === "box") return done(await box.close(tokenHash));
  // A key of the wrong shape matches nothing, but the token is still checked first.
  const no = await box.remove(tokenHash, k);
  return no || isMailKey(k) ? done(no) : fail(404, "Not found");
}

export default {
  async fetch(request, env): Promise<Response> {
    try {
      return await handle(request, env);
    } catch {
      return fail(503, "Try again later"); // storage trouble, for example the daily limit
    }
  },

  // Reading and sealing happen in the box, which has far more processor time than this handler.
  // Any fault there is left to throw: Cloudflare then answers "try later" and the sender retries.
  async email(message, env): Promise<void> {
    const id = idFromAddress(message.to);
    if (!id) return message.setReject("Unknown address");
    if (message.rawSize > MAX_RAW) return message.setReject("Message too large");
    const box = env.BOX.getByName(id);
    const no = (await box.refuses()) ?? (await box.deliver(await new Response(message.raw).arrayBuffer()));
    if (no) message.setReject(no);
  },
} satisfies ExportedHandler<Env>;
