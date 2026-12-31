// One Durable Object per box. It holds a public key, a hash, and sealed mail only the phone can open.
// Nothing is written until POST /box creates the box, so a wrong address leaves nothing behind.
import { DurableObject } from "cloudflare:workers";
import { decodePublicKey, newMailKey, sameHash } from "./box";
import { sealMail } from "./letter";

const DAY = 86_400_000;
export const BOX_LIFE = 400 * DAY;
export const MAIL_LIFE = 7 * DAY;
export const MAX_WAITING = 20;

interface Box {
  pub: string;
  tokenHash: string;
  at: number; // last refresh
}
interface Mail {
  k: string;
  at: number;
  box: string;
}
/** 404 unknown box, 401 wrong token. */
type Refusal = 404 | 401;

const timeOf = (k: string) => Number(k.slice(0, 15));

export class MailBox extends DurableObject<Env> {
  private box(): Box | null {
    const box = this.ctx.storage.kv.get<Box>("box");
    return box && box.at + BOX_LIFE > Date.now() ? box : null;
  }

  /** Waiting mail, oldest first. */
  private waiting(): Mail[] {
    const mails: Mail[] = [];
    for (const [key, box] of this.ctx.storage.kv.list<string>({ prefix: "m:" })) {
      const k = key.slice(2);
      if (timeOf(k) + MAIL_LIFE > Date.now()) mails.push({ k, at: timeOf(k), box });
    }
    return mails;
  }

  private refusal(tokenHash: string): Refusal | null {
    const box = this.box();
    if (!box) return 404;
    return sameHash(tokenHash, box.tokenHash) ? null : 401;
  }

  /** Makes sure the alarm rings by this time. An early ring only looks and sets the next one. */
  private async wakeBy(time: number): Promise<void> {
    const set = await this.ctx.storage.getAlarm();
    if (set === null || set > time) await this.ctx.storage.setAlarm(time);
  }

  /** Creates or refreshes the box. False when it belongs to somebody else. */
  async open(pub: string, tokenHash: string): Promise<boolean> {
    const box = this.box();
    if (box && (box.pub !== pub || !sameHash(box.tokenHash, tokenHash))) return false;
    if (!box && this.ctx.storage.kv.get("box")) await this.ctx.storage.deleteAll(); // expired, alarm still to come
    const at = Date.now();
    this.ctx.storage.kv.put("box", { pub, tokenHash, at } satisfies Box);
    await this.wakeBy(at + BOX_LIFE);
    return true;
  }

  /** Why a mail would be refused right now, or null. */
  refuses(): string | null {
    if (!this.box()) return "Unknown address";
    return this.waiting().length >= MAX_WAITING ? "Mailbox full" : null;
  }

  /** Seals and keeps one mail. Answers the reason when it is refused. */
  async deliver(raw: ArrayBuffer): Promise<string | null> {
    const box = this.box();
    if (!box) return "Unknown address";
    let sealed: string;
    try {
      sealed = await sealMail(new Uint8Array(raw), decodePublicKey(box.pub)!);
    } catch {
      return "Message could not be read";
    }
    // Others may have arrived while this one was read. From here to the write nothing can come between.
    const no = this.refuses();
    if (no) return no;
    const at = Math.max(Date.now(), (this.waiting().at(-1)?.at ?? 0) + 1);
    this.ctx.storage.kv.put(`m:${newMailKey(at)}`, sealed);
    await this.wakeBy(at + MAIL_LIFE);
    return null;
  }

  /** The finished JSON answer: twenty long mails are megabytes, and this side has the processor time. */
  collect(tokenHash: string): string | Refusal {
    return this.refusal(tokenHash) ?? JSON.stringify({ mails: this.waiting() });
  }

  remove(tokenHash: string, k: string): Refusal | null {
    const no = this.refusal(tokenHash);
    if (!no) this.ctx.storage.kv.delete(`m:${k}`);
    return no;
  }

  async close(tokenHash: string): Promise<Refusal | null> {
    const no = this.refusal(tokenHash);
    if (!no) await this.ctx.storage.deleteAll(); // the alarm goes too
    return no;
  }

  async alarm(): Promise<void> {
    const box = this.box();
    if (!box) return this.ctx.storage.deleteAll();
    const old = Array.from(this.ctx.storage.kv.list({ prefix: "m:" }), ([key]) => key)
      .filter((key) => timeOf(key.slice(2)) + MAIL_LIFE <= Date.now());
    for (const key of old) this.ctx.storage.kv.delete(key);
    const oldest = this.waiting()[0];
    await this.ctx.storage.setAlarm(Math.min(box.at + BOX_LIFE, oldest ? oldest.at + MAIL_LIFE : Infinity));
  }
}
