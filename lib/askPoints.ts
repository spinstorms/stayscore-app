/**
 * The phone's answer about a hotel, cut into pieces that can be drawn (Oliver, 29 Dec 2026: "fill out information in a more
 * attractive way"): one line that answers it, then short points, each with the subject it is about. Only the words the model or
 * our own data gave: nothing is added here.
 */
import type { SubjectKey } from './palette';

export interface AskPoint { head?: string; body: string; subject: SubjectKey; icon: string }
export interface AskAnswer { line?: string; points: AskPoint[] }

const RULES: [RegExp, SubjectKey, string][] = [
  [/watch out|know before|noise|noisy|construction|renovat|refurb|adults.only|not (ideal|suited|suitable)|downside|drawback/i, 'care', 'alert-circle'],
  [/guest|review|rating|rated|tripadvisor|booking\.com|loved/i, 'guests', 'heart'],
  [/critic|award|michelin key|forbes|50 best|la liste|travel \+ leisure/i, 'critics', 'ribbon'],
  [/dining|dine|food|breakfast|restaurant|\bbars?\b|cuisine|michelin/i, 'food', 'restaurant'],
  [/transfer|airport|getting there|seaplane|\bdrive\b|flight|location|city centre/i, 'travel', 'airplane'],
  [/pool|beach|reef|\bsea\b|swim|snorkel|hot spring|lagoon|water|ocean/i, 'water', 'water'],
  [/month|weather|season|when to|best time|sunny|rain/i, 'sun', 'sunny'],
  [/price|cost|value|expensive|cheap|night rate|a night/i, 'plain', 'pricetag'],
  [/family|famil|kid|child/i, 'plain', 'people'],
  [/service|staff|concierge|butler/i, 'plain', 'star'],
  [/spa|wellness|calm|quiet|privacy|private/i, 'plain', 'leaf'],
  [/room|suite|villa/i, 'plain', 'bed'],
];

/** what a point is about: its headline decides, its sentence only when the headline doesn't say */
export function aboutWhat(head: string | undefined, body: string): { subject: SubjectKey; icon: string } {
  for (const text of [head, body]) {
    if (!text) continue;
    const hit = RULES.find(([re]) => re.test(text));
    if (hit) return { subject: hit[1], icon: hit[2] };
  }
  return { subject: 'plain', icon: 'sparkles' };
}

const clean = (s: string) =>
  s.replace(/\*\*/g, '').replace(/^["“]|["”]$/g, '').replace(/\s+/g, ' ')
    // "3303 reviews" reads as a year
    .replace(/\b(\d{1,3})(\d{3})(?=\s+(?:verified\s+)?(?:guest\s+)?(?:reviews|guests|ratings)\b)/gi, '$1,$2').trim();
const cap = (s: string) => (s ? s[0].toLocaleUpperCase() + s.slice(1) : s);

/** "Headline: the sentence" in two; a time (15:00), a link or a long run of words before the colon is not a headline */
function split(s: string): { head?: string; body: string } {
  const m = s.match(/^([^:：.!?]{2,38})[:：]\s*(\S.*)$/);
  if (!m || /\d$/.test(m[1]) || m[1].trim().split(/\s+/).length > 6) return { body: s };
  return { head: cap(m[1].trim()), body: cap(m[2]) };
}

const BULLET = /^\s*(?:[•·▪\-*–]|\d+[.)])\s+/;
const BOTTOM = /^\s*\**\s*bottom line\s*\**\s*[:：]\s*\**\s*/i;

export function readAnswer(text: string): AskAnswer {
  const lines = text.split(/\n+/).map((x) => x.trim()).filter(Boolean);
  let line: string | undefined;
  const bullets: string[] = [];
  const rest: string[] = [];
  const anyBullet = lines.some((l) => BULLET.test(l));
  for (const l of lines) {
    if (BOTTOM.test(l.replace(BULLET, ''))) line = clean(l.replace(BULLET, '').replace(BOTTOM, ''));
    else if (BULLET.test(l)) bullets.push(clean(l.replace(BULLET, '')));
    else rest.push(clean(l));
  }
  if (!line && rest.length) {
    // in another language the last line keeps its own word for "Bottom line": it is the only one that isn't a bullet
    const last = anyBullet ? rest.pop()! : rest.shift()!;
    line = anyBullet ? split(last).body : last;
  }
  const all = [...bullets, ...rest].filter((b) => b.length > 1);
  return { line: line ? cap(line) : undefined, points: all.map((b) => { const p = split(b); return { ...p, ...aboutWhat(p.head, p.body) }; }) };
}
