/**
 * Turns links to partner booking sites into Travelpayouts affiliate links, so every outbound booking
 * click from the app earns commission (the website does the same through Travelpayouts "Switch Links").
 * Patterns come from uil data/travelpayouts-programs.json (free Links API, project "Live" 604747);
 * the real dated hotel URL is passed through untouched in `u`, so people land on exactly the same page.
 */
type Program = { p: string; campaign_id: string };

export const MARKER = '809581';
const TRS = '604747';

const PROGRAMS: { host: RegExp; prog: Program }[] = [
  { host: /(^|\.)booking\.com$/, prog: { p: '2076', campaign_id: '84' } },
  { host: /(^|\.)agoda\.com$/, prog: { p: '2854', campaign_id: '104' } },
  { host: /(^|\.)hotels\.com$/, prog: { p: '9123', campaign_id: '637' } },
  { host: /(^|\.)expedia\.[a-z.]+$/, prog: { p: '8645', campaign_id: '594' } },
  { host: /(^|\.)trip\.com$/, prog: { p: '8980', campaign_id: '121' } },
  { host: /(^|\.)klook\.com$/, prog: { p: '4110', campaign_id: '137' } },
  { host: /(^|\.)getyourguide\.[a-z.]+$/, prog: { p: '3965', campaign_id: '108' } },
  { host: /(^|\.)airalo\.com$/, prog: { p: '8310', campaign_id: '541' } },
  { host: /(^|\.)kiwitaxi\.[a-z.]+$/, prog: { p: '647', campaign_id: '1' } },
];

const hostOf = (url: string) => (url.match(/^https?:\/\/([^/?#]+)/i)?.[1] || '').toLowerCase();

export function affiliateUrl(url: string): string {
  if (!url || !/^https?:\/\//i.test(url)) return url;
  const host = hostOf(url);
  if (!host || /(^|\.)(tp\.media|tpx\.lu|tp\.st|prf\.hn)$/.test(host)) return url; // already tracked
  const hit = PROGRAMS.find((x) => x.host.test(host));
  if (!hit) return url;
  return (
    `https://tp.media/r?marker=${MARKER}&trs=${TRS}&p=${hit.prog.p}&campaign_id=${hit.prog.campaign_id}` +
    `&u=${encodeURIComponent(url)}`
  );
}
