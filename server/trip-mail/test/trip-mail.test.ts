import { runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import nacl from "tweetnacl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { idFromPublicKey, toBase64 } from "../src/box";
import worker from "../src/index";
import { dropAttachments } from "../src/letter";
import { mailText, readHtml, stripForwarded, summarise } from "../src/text";

const TOKEN = "a-token-made-up-for-this-test";
const Req = Request<unknown, IncomingRequestCfProperties>;
const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");
const hashOf = async (t: string) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)));

function call(method: string, path: string, { token, body, ip }: { token?: string; body?: unknown; ip?: string } = {}) {
  const headers: Record<string, string> = {};
  if (token) headers.authorization = `Bearer ${token}`;
  if (ip) headers["cf-connecting-ip"] = ip;
  const init = { method, headers, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) };
  return worker.fetch(new Req(`https://trip-mail.example.com${path}`, init), env);
}

/** Delivers a raw mail; answers the reject reason or null. */
async function deliver(to: string, raw: string, rawSize?: number): Promise<string | null> {
  const bytes = new TextEncoder().encode(raw);
  let reason: string | null = null;
  const message = {
    from: "ana@example.com",
    to,
    headers: new Headers(),
    raw: new Response(bytes).body!,
    rawSize: rawSize ?? bytes.length,
    setReject: (r: string) => void (reason = r),
  };
  await worker.email(message as unknown as ForwardableEmailMessage, env);
  return reason;
}

type Phone = nacl.BoxKeyPair & { id: string };
async function newPhone(token = TOKEN): Promise<Phone> {
  const keys = nacl.box.keyPair();
  const res = await call("POST", "/box", { body: { pub: toBase64(keys.publicKey), tokenHash: await hashOf(token) } });
  expect(res.status).toBe(200);
  return { ...keys, id: (await res.json<{ id: string }>()).id };
}
async function collect(phone: Phone) {
  const res = await call("GET", `/mail/${phone.id}`, { token: TOKEN });
  expect(res.status).toBe(200);
  return (await res.json<{ mails: { k: string; at: number; box: string }[] }>()).mails;
}
/** What the phone does. */
function open(phone: Phone, sealed: string) {
  const all = Uint8Array.from(atob(sealed), (c) => c.charCodeAt(0));
  const plain = nacl.box.open(all.subarray(56), all.subarray(32, 56), all.subarray(0, 32), phone.secretKey);
  expect(plain).not.toBeNull();
  return JSON.parse(new TextDecoder().decode(plain!)) as { v: number; from: string; subject: string; date: string; text: string };
}

const HEAD = "From: Ana Example <ana@example.com>\r\nTo: trip@example.com\r\nDate: Mon, 28 Dec 2026 09:30:00 +0000\r\nMIME-Version: 1.0\r\n";
const multipart = (subject: string, text: string, html: string) =>
  `${HEAD}Subject: ${subject}\r\nContent-Type: multipart/alternative; boundary="XX"\r\n\r\n` +
  `--XX\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n${text}\r\n` +
  `--XX\r\nContent-Type: text/html; charset=utf-8\r\n\r\n${html}\r\n--XX--\r\n`;
const htmlOnly = (subject: string, html: string) =>
  `${HEAD}Subject: ${subject}\r\nContent-Type: text/html; charset=utf-8\r\n\r\n${html}\r\n`;

const FLIGHT_LD = {
  "@context": "http://schema.org",
  "@type": "FlightReservation",
  reservationNumber: "ABC123",
  underName: { "@type": "Person", name: "Ana Example" },
  reservationFor: {
    "@type": "Flight",
    flightNumber: "15",
    airline: { "@type": "Airline", name: "British Airways", iataCode: "BA" },
    departureAirport: { "@type": "Airport", iataCode: "LHR", name: "London Heathrow" },
    arrivalAirport: { "@type": "Airport", iataCode: "SIN", name: "Singapore Changi" },
    departureTime: "2026-12-30T21:05:00+00:00",
    arrivalTime: "2026-12-31T18:00:00+08:00",
  },
};
const HOTEL_LD = {
  "@context": "http://schema.org",
  "@type": "LodgingReservation",
  reservationNumber: "H-778",
  reservationFor: {
    "@type": "LodgingBusiness",
    name: "Capella Bangkok",
    address: { "@type": "PostalAddress", streetAddress: "1 Example Road", addressLocality: "Bangkok", addressCountry: "TH" },
  },
  checkinDate: "2027-01-14T00:00:00+07:00",
  checkoutDate: "2027-01-17",
};
const script = (ld: unknown) => `<script type="application/ld+json">${JSON.stringify(ld)}</script>`;

const DAY = 86_400_000;
const stubOf = (id: string) => env.BOX.getByName(id);
/** Everything one box has stored, and its alarm. */
const inside = (id: string) =>
  runInDurableObject(stubOf(id), async (_, state) => ({
    stored: new Map(state.storage.kv.list()),
    alarm: await state.storage.getAlarm(),
    tables: state.storage.sql.exec("SELECT name FROM sqlite_master").toArray().length,
  }));
/** Moves the clock on and lets the alarm ring. */
async function later(id: string, ms: number) {
  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + ms });
  return runDurableObjectAlarm(stubOf(id));
}
afterEach(() => void vi.useRealTimers());

let phone: Phone;
beforeEach(async () => {
  phone = await newPhone();
});

describe("the box", () => {
  it("makes the id from the first 50 bits of the hash", async () => {
    // Worked out separately here, as a string of bits.
    const bits = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(phone.publicKey)))]
      .map((b) => b.toString(2).padStart(8, "0")).join("");
    const id = Array.from({ length: 10 }, (_, i) => "abcdefghijkmnpqrstuvwxyz23456789"[parseInt(bits.slice(i * 5, i * 5 + 5), 2)]).join("");
    expect(phone.id).toBe(id);
    // A fixed pair the app's own tests can use too: 32 bytes 0, 1, 2 ... 31.
    expect(await idFromPublicKey(Uint8Array.from({ length: 32 }, (_, i) => i))).toBe("nng64kmg2s");
  });

  it("refreshes for the same token and refuses another one", async () => {
    const pub = toBase64(phone.publicKey);
    const again = await call("POST", "/box", { body: { pub, tokenHash: await hashOf(TOKEN) } });
    expect(await again.json()).toEqual({ id: phone.id });
    expect((await call("POST", "/box", { body: { pub, tokenHash: await hashOf("other") } })).status).toBe(409);
  });

  it("goes 400 days after the last refresh, with everything in it", async () => {
    await deliver(`trip-${phone.id}@example.com`, htmlOnly("a", "b"));
    await later(phone.id, 300 * DAY);
    const pub = toBase64(phone.publicKey);
    await call("POST", "/box", { body: { pub, tokenHash: await hashOf(TOKEN) } });
    await later(phone.id, 399 * DAY);
    expect((await inside(phone.id)).stored.has("box")).toBe(true);
    // Too late even before the alarm has rung.
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 2 * DAY });
    expect((await call("GET", `/mail/${phone.id}`, { token: TOKEN })).status).toBe(404);
    expect(await runDurableObjectAlarm(stubOf(phone.id))).toBe(true);
    const left = await inside(phone.id);
    expect(left.stored.size).toBe(0);
    expect(left.alarm).toBeNull();
  });

  it("refuses bad input", async () => {
    const pub = toBase64(phone.publicKey);
    const tokenHash = await hashOf(TOKEN);
    for (const body of [
      "not json", "null", "[]", {}, { pub }, { pub: "AAAA", tokenHash }, { pub: pub.slice(1), tokenHash },
      { pub: toBase64(new Uint8Array(33)), tokenHash }, { pub, tokenHash: tokenHash.toUpperCase() }, { pub, tokenHash: "ab" },
    ]) {
      const res = await call("POST", "/box", { body });
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(await res.json()).toHaveProperty("error");
    }
    expect((await call("POST", "/box", { body: "x".repeat(2000) })).status).toBe(413);
    expect((await call("GET", "/box")).status).toBe(405);
    expect((await call("GET", "/")).status).toBe(404);
  });
});

describe("a mail, all the way round", () => {
  it("flight in several parts", async () => {
    const text = "---------- Forwarded message ---------\r\nFrom: Example Air <no-reply@example.com>\r\nDate: Mon, 28 Dec 2026 at 09:00\r\n" +
      "Subject: Your booking ABC123\r\nTo: <ana@example.com>\r\n\r\n\r\nThank you for booking.\r\nBA 15 London to Singapore, 30 Dec 2026 21:05";
    const html = `<html><head><title>x</title>${script(FLIGHT_LD)}</head><body><p>Thank you for booking.</p></body></html>`;
    expect(await deliver(`trip-${phone.id}@example.com`, multipart("Fwd: Your booking ABC123", text, html))).toBeNull();

    const [mail] = await collect(phone);
    expect(mail.k).toMatch(/^\d{15}-\w{8}$/);
    expect(mail.at).toBe(Number(mail.k.slice(0, 15)));
    const letter = open(phone, mail.box);
    expect(letter).toMatchObject({ v: 1, from: "ana@example.com", subject: "Fwd: Your booking ABC123", date: "2026-12-28T09:30:00.000Z" });
    expect(letter.text).toBe(
      "Flight BA 15\nAirline British Airways\nFrom LHR To SIN\nDeparture 30 Dec 2026 21:05\nArrival 31 Dec 2026 18:00\n" +
      "Booking reference ABC123\nName Ana Example\n\nThank you for booking.\nBA 15 London to Singapore, 30 Dec 2026 21:05",
    );
  });

  it("hotel in several parts, the text part being only a pointer", async () => {
    const html = `<div style="display:none">Preheader</div><h1>Your stay</h1><table><tr><td>Nights</td><td>3</td></tr></table>` +
      `<p>We look forward to welcoming you to the riverside in January.</p>${script(HOTEL_LD)}`;
    await deliver(`trip-${phone.id}@example.com`, multipart("Your stay", "View online.", html));
    const { text } = open(phone, (await collect(phone))[0].box);
    expect(text).toBe(
      "Hotel Capella Bangkok\nAddress 1 Example Road, Bangkok, TH\nCheck-in 14 Jan 2027\nCheck-out 17 Jan 2027\nBooking reference H-778\n\n" +
      "Your stay\n\nNights 3\nWe look forward to welcoming you to the riverside in January.",
    );
  });

  it("HTML only", async () => {
    await deliver(`trip-${phone.id}@example.com`, htmlOnly("Stay", "<p>Caf&eacute; Hotel</p><ul><li>Check in: 2 Feb 2027</li><li>2 nights</li></ul>"));
    expect(open(phone, (await collect(phone))[0].box).text).toBe("Café Hotel\n\nCheck in: 2 Feb 2027\n2 nights");
  });

  it("stores nothing readable, keeps it 7 days and logs nothing", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) => vi.spyOn(console, m));
    await deliver(`trip-${phone.id}@example.com`, htmlOnly("Secretsubject", "<p>Secretbody</p>"));
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    const { stored, alarm } = await inside(phone.id);
    expect([...stored.keys()].map((k) => k.slice(0, 2))).toEqual(["bo", "m:"]);
    expect(Object.keys(stored.get("box") as object).sort()).toEqual(["at", "pub", "tokenHash"]);
    const raw = atob([...stored.values()][1] as string);
    for (const word of ["Secret", "ana@", "example.com"]) expect(raw).not.toContain(word);
    expect(alarm! - Date.now()).toBeGreaterThan(7 * DAY - 5000);
    expect(alarm! - Date.now()).toBeLessThanOrEqual(7 * DAY + 5);

    await later(phone.id, 6 * DAY);
    expect(await collect(phone)).toHaveLength(1);
    await later(phone.id, 2 * DAY);
    expect([...(await inside(phone.id)).stored.keys()]).toEqual(["box"]);
    expect(await collect(phone)).toEqual([]);
  });

  it("ignores attachments, wherever they are, and keeps the text after them", async () => {
    const pdf = ("QUJD".repeat(19) + "\r\n").repeat(500);
    const raw = `${HEAD}Subject: Caf\u00e9\r\nContent-Type: multipart/mixed; boundary="XX"\r\n\r\n` +
      `--XX\r\nContent-Type: application/pdf;\r\n name="a.pdf"\r\nContent-Transfer-Encoding: base64\r\n\r\n${pdf}` +
      `--XX\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: 8bit\r\n\r\nCaf\u00e9, 2 nights\r\n--XX--\r\n`;
    const bytes = new TextEncoder().encode(raw);
    expect(dropAttachments(bytes).length).toBeLessThan(700);
    await deliver(`trip-${phone.id}@example.com`, raw);
    expect(open(phone, (await collect(phone))[0].box).text).toBe("Caf\u00e9, 2 nights");
  });

  it("takes upper case and a plus part", async () => {
    expect(await deliver(`TRIP-${phone.id.toUpperCase()}+Work@Example.COM`, htmlOnly("a", "one"))).toBeNull();
    expect(await collect(phone)).toHaveLength(1);
  });
});

describe("refusals", () => {
  it("unknown addresses", async () => {
    for (const to of ["hello@example.com", "trip-aaaaaaaaaa@example.com", `trip-${phone.id}x@example.com`, `xtrip-${phone.id}@example.com`]) {
      expect(await deliver(to, htmlOnly("a", "b")), to).toBe("Unknown address");
    }
    expect((await call("GET", "/mail/aaaaaaaaaa", { token: TOKEN })).status).toBe(404);
    const { stored, alarm, tables } = await inside("aaaaaaaaaa");
    expect({ stored: stored.size, alarm, tables }).toEqual({ stored: 0, alarm: null, tables: 0 });
  });

  it("a mail over 10 MB", async () => {
    expect(await deliver(`trip-${phone.id}@example.com`, "x", 10 * 1024 * 1024 + 1)).toBe("Message too large");
  });

  it("the 21st waiting mail, and lists the 20 oldest first", async () => {
    const to = `trip-${phone.id}@example.com`;
    for (let i = 0; i < 20; i++) expect(await deliver(to, htmlOnly(`n${i}`, "b"))).toBeNull();
    expect(await deliver(to, htmlOnly("n20", "b"))).toBe("Mailbox full");
    expect((await collect(phone)).map((m) => open(phone, m.box).subject)).toEqual(Array.from({ length: 20 }, (_, i) => `n${i}`));
  });

  it("a wrong or missing token, and an unknown box", async () => {
    expect((await call("GET", `/mail/${phone.id}`, { token: "wrong" })).status).toBe(401);
    expect((await call("GET", `/mail/${phone.id}`)).status).toBe(401);
    expect((await call("DELETE", `/box/${phone.id}`, { token: "wrong" })).status).toBe(401);
    expect((await call("DELETE", `/mail/${phone.id}/x`, { token: "wrong" })).status).toBe(401);
    expect((await call("GET", "/mail/aaaaaaaaaa", { token: TOKEN })).status).toBe(404);
    expect((await call("GET", "/mail/nope", { token: TOKEN })).status).toBe(404);
  });

  it("stops at exactly 20 when 25 arrive together", async () => {
    const answers = await Promise.all(Array.from({ length: 25 }, () => deliver(`trip-${phone.id}@example.com`, htmlOnly("a", "b"))));
    expect(answers.filter((a) => a === null)).toHaveLength(20);
    expect(await collect(phone)).toHaveLength(20);
  });

  it("a caller that asks too often, without touching others", async () => {
    const post = (ip: string) => call("POST", "/box", { ip, body: {} });
    const statuses = [];
    for (let i = 0; i < 12; i++) statuses.push((await post("192.0.2.1")).status);
    expect(statuses).toEqual([...Array(10).fill(400), 429, 429]);
    expect((await post("192.0.2.2")).status).toBe(400);
    expect((await call("GET", `/mail/${phone.id}`, { ip: "192.0.2.1", token: TOKEN })).status).toBe(200);
    // One IPv6 home counts as one caller.
    for (let i = 0; i < 10; i++) await post(`2001:db8:1:2::${i}`);
    expect((await post("2001:db8:1:2:9:9:9:9")).status).toBe(429);
    expect((await post("2001:db8:1:3::1")).status).toBe(400);
  });

  it("lets a fault in the box throw, so that the sender tries again", async () => {
    const box = { refuses: async () => null, deliver: () => Promise.reject(new Error("box down")) };
    const broken = { ...env, BOX: { getByName: () => box } } as unknown as Env;
    const message = { to: `trip-${phone.id}@example.com`, rawSize: 1, raw: new Response("x").body, setReject: vi.fn() };
    await expect(worker.email(message as unknown as ForwardableEmailMessage, broken)).rejects.toThrow("box down");
    expect(message.setReject).not.toHaveBeenCalled();
  });
});

describe("deleting", () => {
  it("one mail, then the box with the rest", async () => {
    const to = `trip-${phone.id}@example.com`;
    await deliver(to, htmlOnly("a", "b"));
    await deliver(to, htmlOnly("c", "d"));
    const [one, two] = await collect(phone);
    expect((await call("DELETE", `/mail/${phone.id}/${one.k}`, { token: TOKEN })).status).toBe(204);
    expect((await collect(phone)).map((m) => m.k)).toEqual([two.k]);
    expect((await call("DELETE", `/box/${phone.id}`, { token: TOKEN })).status).toBe(204);
    const left = await inside(phone.id);
    expect(left.stored.size).toBe(0);
    expect(left.alarm).toBeNull();
    expect((await call("GET", `/mail/${phone.id}`, { token: TOKEN })).status).toBe(404);
    expect(await deliver(to, htmlOnly("a", "b"))).toBe("Unknown address");
  });
});

describe("reading HTML", () => {
  const t = (html: string) => readHtml(html).text;
  it("drops what a person would not see", () => {
    expect(t("<head><style>p{}</style><title>T</title></head><body>a<!-- no -->b<script>no</script></body>")).toBe("ab");
    expect(t(`<div style="color:red;max-height:0;overflow:hidden">no<div>no</div>no</div>yes`)).toBe("yes");
    expect(t(`<div style="max-height:600px">yes</div><span hidden>no</span>`)).toBe("yes");
    expect(t(`<td style="opacity:0.9">yes</td>`)).toBe("yes");
  });
  it("copes with broken HTML instead of losing the booking", () => {
    expect(t(`<div style="display:none">pre<p>Flight BA 15</p>`)).toContain("Flight BA 15");
    expect(t(`<a title="oops>Flight</a> BA 15`)).toContain("BA 15");
    expect(t("5 < 6 and <b>7 &gt; 6</b> &amp;amp; &#8364;9 &unknown;")).toBe("5 < 6 and 7 > 6 &amp; €9 &unknown;");
    expect(t("<style>a{} Flight BA 15")).toContain("Flight BA 15");
  });
  it("stays quick on hostile input", () => {
    for (const bit of ["<", "<!--", "<a \"", "<div hidden>", "<script", "<script>", "< ", "&", "<td "]) {
      const started = performance.now();
      mailText("", bit.repeat(300_000));
      mailText(bit.repeat(300_000));
      expect(performance.now() - started, bit).toBeLessThan(3000);
    }
  });
  it("caps the text at 100 KB without cutting a letter", () => {
    const text = mailText("é".repeat(80_000));
    expect(new TextEncoder().encode(text).length).toBe(102_400);
    expect(text.endsWith("é")).toBe(true);
  });
});

describe("forwarded headers", () => {
  it("Apple Mail, quoted", () => {
    expect(stripForwarded("Begin forwarded message:\n\n> From: Hotel <stay@example.com>\n> Subject: Stay\n> Date: 1 January 2027\n> To: ana@example.com\n> \n> Check-in 14 Jan")).toBe("Check-in 14 Jan");
  });
  it("Outlook, in another language, after a note", () => {
    expect(stripForwarded("See below\n\n________________________________\nVon: Hotel <stay@example.com>\nGesendet: Montag\nAn: ana@example.com\nBetreff: Stay\n\nAnreise 14.01.2027")).toBe("See below\n\nAnreise 14.01.2027");
  });
  it("leaves a ticket that has From, To and Date lines", () => {
    const ticket = "----- Your flight -----\nFrom: London\nTo: Singapore\nDate: 30 Dec 2026\nHelp: help@example.com";
    expect(stripForwarded(ticket)).toBe(ticket);
  });
});

describe("JSON-LD", () => {
  it("lists, graphs, several flights and raw line breaks", () => {
    const back = { ...FLIGHT_LD, reservationFor: { ...FLIGHT_LD.reservationFor, flightNumber: "BA16" } };
    const text = summarise([[FLIGHT_LD, { "@graph": [back] }]]);
    expect(text).toContain("Flight BA 15\n");
    expect(text).toContain("Flight BA 16\n");
    const { data } = readHtml(`<script type='application/ld+json'>{"@type":"http://schema.org/LodgingReservation","reservationFor":{"name":"Hotel\nExample"},"checkinTime":"2027-01-14T15:00"}</script>`);
    expect(summarise(data)).toBe("Hotel Example\nCheck-in 14 Jan 2027 15:00");
  });
  it("other kinds, and rubbish", () => {
    expect(summarise([{ "@type": "TrainReservation", reservationFor: { trainNumber: "9012", departureStation: { name: "Paris" }, arrivalStation: { name: "London" }, departureTime: "2027-02-01T10:13" } }]))
      .toBe("Train 9012\nFrom Paris To London\nDeparture 1 Feb 2027 10:13");
    expect(summarise([null, 3, "x", {}, { "@type": "Organization", name: "Example" }, { "@type": "FlightReservation" }])).toBe("");
    expect(readHtml(`<script type="application/ld+json">{oops</script>hi`)).toEqual({ text: "hi", data: [] });
  });
});
