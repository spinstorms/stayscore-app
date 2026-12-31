// Turns an email into plain text that the phone can read bookings from.

const MAX_TEXT = 100 * 1024; // bytes
const MAX_HTML = 2_000_000; // characters

/** The whole job: booking summary first, then the best version of the body. */
export function mailText(plain = "", html = ""): string {
  const page = html ? readHtml(html.slice(0, MAX_HTML)) : { text: "", data: [] };
  const own = tidy(plain.slice(0, MAX_HTML));
  // Some senders put only "view this in your browser" in the text part.
  const body = own.length * 2 >= page.text.length ? own : page.text;
  const summary = summarise(page.data);
  return cap([summary, stripForwarded(body)].filter(Boolean).join("\n\n"), MAX_TEXT);
}

function cap(text: string, max: number): string {
  const bytes = new TextEncoder().encode(text);
  if (bytes.length <= max) return text;
  let end = max;
  while ((bytes[end] & 0xc0) === 0x80) end--; // never cut a letter in half
  return new TextDecoder().decode(bytes.subarray(0, end));
}

/** One space at most, no trailing spaces, one blank line at most, no invisible padding letters. */
function tidy(text: string): string {
  return text
    .replace(/[\u00ad\u034f\u200b-\u200f\u2060\ufeff]/g, "")
    .split(/\r\n|\r|\n/)
    .map((line) => line.replace(/[^\S\n]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// ---------------------------------------------------------------- HTML

const NEVER_SHOWN = new Set(["script", "style", "title", "template", "noscript", "svg", "textarea"]);
const NO_CLOSE = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "wbr"]);
const LINES = new Set(["div", "tr", "li", "ul", "ol", "dl", "dt", "dd", "hr", "section", "article", "header", "footer", "address", "blockquote", "center", "body"]);
const PARAGRAPHS = new Set(["p", "table", "h1", "h2", "h3", "h4", "h5", "h6"]);
const HIDDEN = /display\s*:\s*none|visibility\s*:\s*hidden|(?:^|[;"'\s])(?:max-height|opacity)\s*:\s*0(?:px|%)?\s*(?:!important\s*)?(?:[;"']|$)/i;

interface Page {
  text: string;
  data: unknown[]; // parsed JSON-LD
}

/** A single forward pass, so that a badly made mail cannot make it slow. */
export function readHtml(html: string, dropHidden = true): Page {
  const data: unknown[] = [];
  const missing = new Set<string>(); // closing tags already known to be absent
  let trustQuotes = true;
  const out: string[] = [];
  let last = "\n"; // last character written
  let hidden = null as { name: string; depth: number } | null;
  let i = 0;

  const put = (s: string) => {
    if (!s) return;
    out.push(s);
    last = s[s.length - 1];
  };
  const say = (raw: string) => {
    if (hidden || !raw) return;
    const s = raw.replace(/\s+/g, " ");
    put(last === " " || last === "\n" ? s.replace(/^ /, "") : s);
  };
  const newLine = () => {
    if (last !== "\n") put("\n");
  };

  while (i < html.length) {
    const lt = html.indexOf("<", i);
    say(html.slice(i, lt < 0 ? undefined : lt));
    if (lt < 0) break;

    if (html.startsWith("<!--", lt)) {
      const end = html.indexOf("-->", lt + 4);
      i = end < 0 ? html.length : end + 3;
      continue;
    }
    if (!/[a-z/!?]/i.test(html[lt + 1] ?? "")) {
      say("<");
      i = lt + 1;
      continue;
    }

    let end = trustQuotes ? tagEnd(html, lt) : html.indexOf(">", lt);
    if (end < 0 && trustQuotes) {
      trustQuotes = false; // a quote that never closes
      end = html.indexOf(">", lt);
    }
    if (end < 0) break;
    const tag = html.slice(lt + 1, end);
    i = end + 1;
    const name = /^\/?([a-z][a-z0-9:]*)/i.exec(tag.slice(0, 40))?.[1].toLowerCase();
    if (!name) continue;
    const closing = tag[0] === "/";

    if (!closing && NEVER_SHOWN.has(name) && !tag.endsWith("/")) {
      const from = i;
      const close = new RegExp(`</${name}\\b[^>]{0,20}>`, "gi");
      close.lastIndex = from;
      const found = missing.has(name) ? null : close.exec(html);
      if (!found) {
        missing.add(name);
        continue;
      }
      i = close.lastIndex;
      if (name === "script" && /ld\+json/i.test(tag)) {
        const value = parseLoose(html.slice(from, found.index));
        if (value !== undefined) data.push(value);
      }
      continue;
    }

    if (hidden) {
      if (hidden.name === "head" && name === "body") hidden = null;
      else {
        if (name === hidden.name && !tag.endsWith("/")) hidden.depth += closing ? -1 : 1;
        if (hidden.depth === 0) hidden = null;
        continue;
      }
    } else if (dropHidden && !closing && !NO_CLOSE.has(name) && !tag.endsWith("/") && (name === "head" || isHidden(tag))) {
      hidden = { name, depth: 1 };
      continue;
    }

    if (name === "br") put("\n");
    else if (LINES.has(name)) newLine();
    else if (PARAGRAPHS.has(name)) {
      newLine();
      if (closing && name !== "table") put("\n");
    } else if ((name === "td" || name === "th") && !closing) say(" ");
  }

  // A hidden block that never closed would swallow the booking: read again and keep everything.
  if (hidden && dropHidden) return readHtml(html, false);
  return { text: tidy(decodeEntities(out.join(""))), data };
}

function tagEnd(html: string, from: number): number {
  let quote = "";
  for (let i = from + 1; i < html.length; i++) {
    const c = html[i];
    if (quote) {
      if (c === quote) quote = "";
    } else if (c === ">") return i;
    else if ((c === '"' || c === "'") && /[=\s]/.test(html[i - 1])) quote = c;
  }
  return -1;
}

function isHidden(tag: string): boolean {
  const style = /\sstyle\s*=\s*("[^"]*"|'[^']*'|[^\s"'>]+)/i.exec(tag)?.[1];
  if (style && HIDDEN.test(style)) return true;
  return /\shidden(?=[\s=]|$)/i.test(tag.replace(/"[^"]*"|'[^']*'/g, '""'));
}

const NAMED: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", ndash: "\u2013", mdash: "\u2014", lsquo: "\u2018",
  rsquo: "\u2019", sbquo: "\u201a", ldquo: "\u201c", rdquo: "\u201d", bdquo: "\u201e", hellip: "\u2026",
  bull: "\u2022", euro: "\u20ac", trade: "\u2122", rarr: "\u2192", larr: "\u2190", ensp: " ", emsp: " ",
  thinsp: " ", zwnj: "", zwj: "", OElig: "\u0152", oelig: "\u0153", Scaron: "\u0160", scaron: "\u0161",
};
// The Latin-1 names, in order from character 160.
("nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute " +
  "micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest Agrave Aacute Acirc Atilde Auml Aring AElig " +
  "Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash " +
  "Ugrave Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc " +
  "euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml " +
  "yacute thorn yuml").split(" ").forEach((name, i) => (NAMED[name] = String.fromCharCode(160 + i)));

export function decodeEntities(text: string): string {
  return text.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|([a-z][a-z0-9]{1,8}));?/gi, (all, hex, dec, name) => {
    if (name) return Object.hasOwn(NAMED, name) ? NAMED[name] : all;
    const code = hex ? parseInt(hex, 16) : Number(dec);
    return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : "";
  });
}

// ---------------------------------------------------------------- Forwarded headers

const HEADER =
  /^\*?(from|sent|date|to|cc|bcc|subject|reply-to|von|gesendet|datum|an|betreff|de|envoyé|enviado|enviado el|fecha|para|à|objet|asunto|assunto|data|da|a|inviato|oggetto|van|verzonden|aan|onderwerp)\s?:\*?(?:\s|$)/i;
const SUBJECT = /^\*?(subject|betreff|objet|asunto|assunto|oggetto|onderwerp)\s?:/i;
const MARKER = /^(?:-{3,} ?(?:forwarded message|original message) ?-{3,}|begin forwarded message:?)$/i;
const RULE = /^(?:-{3,}[^-]+-{3,}|_{10,}|-{10,})$/;

/**
 * Drops the header block a mail app adds when forwarding. A block only counts when it holds a
 * subject line and an email address, so "From: London / To: Paris / Date: ..." in a ticket stays.
 */
export function stripForwarded(text: string): string {
  let lines = text.split("\n");
  // Apple Mail quotes the forwarded text with "> ".
  if (lines.some((l) => MARKER.test(l.replace(/^[> ]+/, "")))) lines = lines.map((l) => l.replace(/^(?:> ?)+/, ""));

  const kept: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (MARKER.test(lines[i])) continue;
    if (HEADER.test(lines[i])) {
      let end = i;
      while (
        end < lines.length && end - i < 15 &&
        (HEADER.test(lines[end]) || (end > i && lines[end] !== "" && /^[^:]*@[^:]*$/.test(lines[end])))
      ) end++;
      const block = lines.slice(i, end);
      if (block.length >= 3 && block.some((l) => SUBJECT.test(l)) && block.some((l) => l.includes("@"))) {
        while (kept.length && kept[kept.length - 1] === "") kept.pop();
        if (kept.length && RULE.test(kept[kept.length - 1])) kept.pop();
        kept.push("");
        i = end - 1;
        continue;
      }
    }
    kept.push(lines[i]);
  }
  return tidy(kept.join("\n"));
}

// ---------------------------------------------------------------- schema.org JSON-LD

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
/** First of a list, or the thing itself. */
const one = (v: unknown): unknown => (Array.isArray(v) ? v[0] : v);
const obj = (v: unknown): Obj => {
  const first = one(v);
  return isObj(first) ? first : {};
};
/** A short single line. Objects give their name. */
function str(v: unknown): string {
  const first = one(v);
  if (typeof first === "string" || typeof first === "number") {
    return decodeEntities(String(first).slice(0, 300)).replace(/\s+/g, " ").trim();
  }
  return isObj(first) && first.name !== undefined && !isObj(first.name) ? str(first.name) : "";
}
const first = (...values: unknown[]): string => values.map(str).find(Boolean) ?? "";

function parseLoose(raw: string): unknown {
  const text = raw.replace(/^\s*(?:<!--|<!\[CDATA\[|\/\/<!\[CDATA\[)|(?:-->|\/?\/?\]\]>)\s*$/g, "");
  for (const attempt of [text, text.replace(/[\r\n\t]+/g, " ")]) {
    try {
      return JSON.parse(attempt);
    } catch {
      // Raw line breaks inside strings are common: the second attempt covers them.
    }
  }
  return undefined;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2026-12-30T21:05:00+00:00" to "30 Dec 2026 21:05": the clock as written, no time zone sums. */
function when(...values: unknown[]): string {
  const value = first(...values);
  const m = /^(\d{4})-(\d\d)-(\d\d)(?:[T ](\d\d):(\d\d))?/.exec(value);
  if (!m || !MONTHS[Number(m[2]) - 1]) return value;
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}${m[4] ? ` ${m[4]}:${m[5]}` : ""}`;
}
/** Hotels often send midnight when they mean "no time given". */
const day = (...values: unknown[]) => when(...values).replace(/ 00:00$/, "");

function address(v: unknown): string {
  const a = obj(v);
  const parts = [a.streetAddress, a.addressLocality, a.addressRegion, a.postalCode, a.addressCountry];
  return str(v) || parts.map(str).filter(Boolean).join(", ");
}

const line = (label: string, value: string) => (value ? `${label} ${value}` : "");
const place = (v: unknown) => first(obj(v).iataCode, v);
const route = (from: string, to: string) => [line("From", from), line("To", to)].filter(Boolean).join(" ");

function describe(type: string, r: Obj): string[] {
  const what = type.endsWith("Reservation") ? obj(r.reservationFor) : r;
  const kind = type.replace(/Reservation$/, "");
  const lines: string[] = [];

  if (kind === "Flight") {
    const airline = obj(what.airline ?? what.provider);
    const code = str(airline.iataCode).toUpperCase();
    const number = str(what.flightNumber).toUpperCase();
    const joined = code && number.replace(/\s/g, "").startsWith(code) ? number.replace(/\s/g, "").slice(code.length) : number;
    lines.push(
      line("Flight", [code, joined].filter(Boolean).join(" ")),
      line("Airline", str(airline.name)),
      route(place(what.departureAirport), place(what.arrivalAirport)),
      line("Departure", when(what.departureTime)),
      line("Arrival", when(what.arrivalTime)),
      line("Departure terminal", str(what.departureTerminal)),
      line("Arrival terminal", str(what.arrivalTerminal)),
      line("Seat", first(r.airplaneSeat, obj(obj(r.reservedTicket).ticketedSeat).seatNumber)),
    );
  } else if (kind === "Lodging") {
    const name = str(what.name);
    lines.push(
      /^hotel\b/i.test(name) ? name : line("Hotel", name),
      line("Address", address(what.address)),
      line("Check-in", day(r.checkinTime, r.checkinDate)),
      line("Check-out", day(r.checkoutTime, r.checkoutDate)),
      line("Phone", str(what.telephone)),
    );
  } else {
    const label = { FoodEstablishment: "Restaurant", RentalCar: "Rental car" }[kind] ?? (kind || "Booking");
    const from = what.departureStation ?? what.departureBusStop ?? what.departureBoatTerminal ?? r.pickupLocation;
    const to = what.arrivalStation ?? what.arrivalBusStop ?? what.arrivalBoatTerminal ?? r.dropoffLocation;
    lines.push(
      line(label, first(what.name, what.trainNumber, what.busNumber, what.trainName, what.busName)),
      line("Address", address(what.address ?? obj(what.location).address)),
      route(place(from), place(to)),
      line("Departure", when(what.departureTime)),
      line("Arrival", when(what.arrivalTime)),
      line("Start", when(r.startTime, what.startDate)),
      line("End", when(r.endTime, what.endDate)),
      line("Pick-up", when(r.pickupTime)),
      line("Drop-off", when(r.dropoffTime)),
    );
  }
  const found = lines.filter(Boolean);
  if (!found.length) return [];
  return [
    ...found,
    line("Booking reference", first(r.reservationNumber, r.reservationId)),
    line("Name", str(r.underName)),
    /cancel/i.test(str(r.reservationStatus)) ? "Status Cancelled" : "",
  ].filter(Boolean);
}

export function summarise(data: unknown[]): string {
  const blocks = new Set<string>();
  const walk = (node: unknown, depth: number) => {
    if (depth > 6 || blocks.size >= 40) return;
    if (Array.isArray(node)) return node.forEach((n) => walk(n, depth + 1));
    if (!isObj(node)) return;
    const types = (Array.isArray(node["@type"]) ? node["@type"] : [node["@type"]]).map((t) => str(t).replace(/^.*[/#:]/, ""));
    const type = types.find((t) => t.endsWith("Reservation") || t === "Flight");
    if (type) {
      // One reservation can hold several flights.
      const items = Array.isArray(node.reservationFor) ? node.reservationFor : [node.reservationFor];
      for (const item of items) {
        const block = describe(type, { ...node, reservationFor: item }).join("\n");
        if (block) blocks.add(block);
      }
    }
    for (const key of ["@graph", "subReservation", "itemListElement", "item", "mainEntity", "reservations"]) {
      if (node[key]) walk(node[key], depth + 1);
    }
  };
  walk(data, 0);
  return [...blocks].join("\n\n");
}
