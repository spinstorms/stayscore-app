import { setPendingSharedFile } from '../lib/bookingImportNative';
import { openDirections } from '../lib/directions';
import { startNextFlightLive } from '../lib/liveFlight';
import { routes } from '../lib/nav';
import { importWebTrip } from '../lib/webTripImport';

/**
 * A booking PDF or screenshot opened with StayOdds ("Open in StayOdds" / Share › StayOdds) arrives as a file link.
 * It is not a screen, so it is handed to the Trip Planner's booking import instead.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    // The Watch's flight timer (or its notification): put the next flight on the Lock Screen, show the trip
    if (/^(?:stayodds:\/\/|\/)?live-flight/i.test(path)) {
      void startNextFlightLive();
      return '/my-trips';
    }
    // A trip planned on stayodds.com ("Open in the app"): the trip is inside the link
    const tm = path.match(/^(?:stayodds:\/\/|\/)?import-trip\?(?:.*&)?t=([^&]+)/i);
    if (tm) {
      importWebTrip(tm[1]);
      return '/my-trips';
    }
    // Sync my devices QR (stayodds.com/link?c=..&k=..), opened by the iPhone camera as a universal link
    const lk = path.match(/^(?:https?:\/\/(?:www\.)?stayodds\.com)?\/?link\/?[?#](.*)$/i);
    if (lk) return `/link?${lk[1]}`;
    // a flight someone shared (stayodds.com/flight/?f=..): offer to follow it in Family
    // a flight's notification, card or widget: each tap counts, so a second tap comes back to that flight after you have
    // looked at another one (30 Dec 2026)
    const fl = path.match(/^(?:stayodds:\/\/|\/)?\/?flights\/?\?(.*\bcarrier=.*)$/i);
    if (fl) return `${process.env.EXPO_OS === 'ios' ? '/my-flights' : '/flights'}?${fl[1]}&tap=${Date.now()}`;
    // iPhone and iPad: any other link to Flights (a widget, Siri, the icon's menu) opens it in the bar too, so Home is always
    // there (30 Dec 2026). A shared flight or a history file still opens over the page you are on.
    const bar = process.env.EXPO_OS === 'ios' ? path.match(/^(?:stayodds:\/\/|\/)?\/?flights\/?(?:\?(.*))?$/i) : null;
    if (bar && !/(?:^|&)(?:f|history)=/.test(bar[1] ?? '')) return `/my-flights${bar[1] ? `?${bar[1]}&tap=${Date.now()}` : ''}`;
    const fp = path.match(/^(?:https?:\/\/(?:www\.)?stayodds\.com|stayodds:\/)?\/?flight\/?\?([^#]*)/i);
    if (fp) return `/flights?${fp[1]}`;
    // Watch, Deals and Holidays are tabs on wide screens only: on a phone these links (the Latest film widget uses
    // stayodds://watch) landed on Home. The same pages opened on top work on every screen (27 Dec 2026).
    // Siri's "Ask StayOdds": each question counts, also the same one twice
    if (/^(?:stayodds:\/\/|\/)?\/?explore\/?\?(?:.*&)?ask=1(?:&|$)/i.test(path)) return `${path.replace(/^stayodds:\/\//i, '/')}&tap=${Date.now()}`;
    const wide = path.match(/^(?:stayodds:\/\/|\/)?(watch|deals|holidays)\/?(\?.*)?$/i);
    if (wide) return { watch: '/videos', deals: '/offers', holidays: '/holiday-dates' }[wide[1].toLowerCase()] + (wide[2] ?? '');
    // Insights is a tab on Android only: on iPhone and iPad this link landed on Home
    const ins = path.match(/^(?:stayodds:\/\/|\/)?\/?insights\/?(\?.*)?$/i);
    if (ins) return routes.insights() + (ins[1] ?? '');
    // stayodds.com hotel pages (universal links, and the App Clip handing over to the full app): /stayodds/<slug>/
    const hp = path.match(/^(?:https?:\/\/(?:www\.)?stayodds\.com)?\/?stayodds\/([^/?#]+)/i);
    if (hp) return `/hotel/${hp[1]}`;
    // a flight history file from Flighty or another app
    if (/^(file|content):\/\/.*\.csv$/i.test(path)) return `/flights?history=${encodeURIComponent(path)}`;
    if (/^(file|content):\/\//i.test(path)) {
      setPendingSharedFile(path);
      return '/my-trips';
    }
    // "Drive there" from a widget, Siri or a Live Activity: open the maps app, and show the hotel underneath
    const m = path.match(/^(?:stayodds:\/\/|\/)?directions\?(.*)$/i);
    if (m) {
      const q: Record<string, string> = {};
      for (const part of m[1].split('&')) {
        const [k, v = ''] = part.split('=');
        if (k) q[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' '));
      }
      const lat = Number(q.lat);
      const lng = Number(q.lng);
      if (q.lat && q.lng && Number.isFinite(lat) && Number.isFinite(lng)) void openDirections(lat, lng, q.name || undefined);
      const id = q.id;
      return id ? `/hotel/${id}` : '/';
    }
    // The Drive widget (and older widgets) hand over an Apple Maps link ("maps://?daddr=lat,lng&q=Hotel").
    // iOS opens StayOdds with it, and the router used to read q= as a search. Go straight to the maps app instead.
    if (/^maps:|maps\.apple\.com|[?&]daddr=/i.test(path)) {
      const qs = path.includes('?') ? path.slice(path.indexOf('?') + 1) : '';
      const q: Record<string, string> = {};
      for (const part of qs.split('&')) {
        const [k, v = ''] = part.split('=');
        if (k) q[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' '));
      }
      const [la, ln] = (q.daddr || q.ll || '').split(',');
      const lat = Number(la);
      const lng = Number(ln);
      if (la && ln && Number.isFinite(lat) && Number.isFinite(lng)) void openDirections(lat, lng, q.q || undefined);
      return '/my-trips';
    }
  } catch {
    // fall through to normal routing
  }
  const onMap = /^(?:stayodds:\/\/|\/)?map(?=$|[?/])\/?(.*)$/.exec(path);
  if (onMap && process.env.EXPO_OS === 'ios') return `/(tabs)/(explore)/map${onMap[1]}`;
  return path;
}
