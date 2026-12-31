// One raw email in, one sealed letter out.
import PostalMime from "postal-mime";
import { seal } from "./box";
import { mailText } from "./text";

/**
 * Cuts the contents of pictures, PDFs and other files out of the raw mail before it is parsed.
 * The jumps from boundary to boundary are native searches, so a 9 MB attachment costs almost nothing.
 */
export function dropAttachments(raw: Uint8Array): Uint8Array {
  const text = new TextDecoder("latin1").decode(raw); // one letter per byte, so positions match
  const kept: Uint8Array[] = [];
  let from = 0;
  let at = text.indexOf("\n--");
  while (at >= 0) {
    const next = text.indexOf("\n--", at + 3);
    const part = text.slice(at + 1, Math.min(at + 4000, next < 0 ? text.length : next));
    const head = /^--[^\r\n]+\r?\n((?:[^\r\n]+\r?\n)+)\r?\n/.exec(part);
    if (head && /^content-type:\s*(?:image|audio|video|font|application)\//im.test(head[1])) {
      kept.push(raw.subarray(from, at + 1 + head[0].length));
      from = next < 0 ? text.length : next;
    }
    at = next;
  }
  if (!kept.length) return raw;
  kept.push(raw.subarray(from));
  const out = new Uint8Array(kept.reduce((n, piece) => n + piece.length, 0));
  let n = 0;
  for (const piece of kept) {
    out.set(piece, n);
    n += piece.length;
  }
  return out;
}

export async function sealMail(raw: Uint8Array, pub: Uint8Array): Promise<string> {
  const mail = await PostalMime.parse(dropAttachments(raw));
  const date = new Date(mail.date ?? Date.now());
  return seal(
    {
      v: 1,
      from: (mail.from?.address ?? "").slice(0, 320),
      subject: (mail.subject ?? "").slice(0, 1000),
      date: (Number.isNaN(date.getTime()) ? new Date() : date).toISOString(),
      text: mailText(mail.text, mail.html),
    },
    pub,
  );
}
