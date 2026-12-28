import { iataAirline } from './airlineCodes';

/**
 * What people type for a flight, read as its number: "qf 2", "QF002", "Qantas 2", "QFA2", "BA–15", "flight BA15 " (Oliver, 28 Dec
 * 2026: "it needs to be simple to input the flight data, and it shouldn't require a degree"). Only for boxes that ask for a flight:
 * a train called "ICE 123" must not become an Icelandair flight.
 */
const NAMES: Record<string, string> = {
  qatar: 'QR', qatarairways: 'QR', emirates: 'EK', etihad: 'EY', etihadairways: 'EY', british: 'BA', britishairways: 'BA', virgin: 'VS', virginatlantic: 'VS',
  virginaustralia: 'VA', singapore: 'SQ', singaporeairlines: 'SQ', cathay: 'CX', cathaypacific: 'CX', thai: 'TG', thaiairways: 'TG', garuda: 'GA', garudaindonesia: 'GA',
  malaysia: 'MH', malaysiaairlines: 'MH', japanairlines: 'JL', jal: 'JL', ana: 'NH', allnippon: 'NH', koreanair: 'KE', korean: 'KE', asiana: 'OZ', asianaairlines: 'OZ',
  lufthansa: 'LH', airfrance: 'AF', klm: 'KL', turkish: 'TK', turkishairlines: 'TK', united: 'UA', unitedairlines: 'UA', american: 'AA', americanairlines: 'AA',
  delta: 'DL', deltaairlines: 'DL', aircanada: 'AC', westjet: 'WS', qantas: 'QF', airnewzealand: 'NZ', jetstar: 'JQ', srilankan: 'UL', srilankanairlines: 'UL',
  airindia: 'AI', indigo: '6E', akasa: 'QP', akasaair: 'QP', flydubai: 'FZ', omanair: 'WY', saudia: 'SV', gulfair: 'GF', kuwaitairways: 'KU', royaljordanian: 'RJ',
  iberia: 'IB', vueling: 'VY', finnair: 'AY', sas: 'SK', scandinavian: 'SK', norwegian: 'DY', swiss: 'LX', austrian: 'OS', aerlingus: 'EI', easyjet: 'U2', ryanair: 'FR',
  wizz: 'W6', wizzair: 'W6', jet2: 'LS', tui: 'BY', loganair: 'LM', tap: 'TP', tapairportugal: 'TP', ita: 'AZ', itaairways: 'AZ', aegean: 'A3', aegeanairlines: 'A3',
  lot: 'LO', brussels: 'SN', brusselsairlines: 'SN', icelandair: 'FI', eurowings: 'EW', condor: 'DE', pegasus: 'PC', airbaltic: 'BT', transavia: 'HV', volotea: 'V7',
  airasia: 'AK', thaiairasia: 'FD', scoot: 'TR', batikair: 'ID', lionair: 'JT', vietnamairlines: 'VN', vietjet: 'VJ', philippineairlines: 'PR', cebupacific: '5J',
  chinaairlines: 'CI', evaair: 'BR', eva: 'BR', starlux: 'JX', airchina: 'CA', chinaeastern: 'MU', chinasouthern: 'CZ', hainan: 'HU', hainanairlines: 'HU', bangkokairways: 'PG',
  maldivian: 'Q2', elal: 'LY', egyptair: 'MS', ethiopian: 'ET', ethiopianairlines: 'ET', kenyaairways: 'KQ', royalairmaroc: 'AT', southafricanairways: 'SA', airlink: '4Z',
  airmauritius: 'MK', latam: 'LA', avianca: 'AV', copa: 'CM', copaairlines: 'CM', aeromexico: 'AM', gol: 'G3', azul: 'AD', jetblue: 'B6', southwest: 'WN',
  southwestairlines: 'WN', alaska: 'AS', alaskaairlines: 'AS', spirit: 'NK', frontier: 'F9', hawaiian: 'HA', hawaiianairlines: 'HA',
};

export function flightFromText(text?: string | null): string | null {
  const s = (text || '')
    .normalize('NFKC')
    .toUpperCase()
    .replace(/[\u200E\u200F\u2060-\u2069]/g, '')
    .replace(/[\s.\-_/\u2010-\u2015#]+/g, ' ')
    .replace(/^ ?(?:FLIGHT|FLT)(?: NUMBER| NO)? /, '')
    .trim();
  const ok = (c: string | null, n: string) => (c && !/^\d\d$/.test(c) && +n > 0 ? `${c}${+n}` : null);
  // the two characters on the ticket
  let m = /^([A-Z0-9]{2}) ?0*(\d{1,4}) ?[A-Z]?$/.exec(s);
  if (m && !/^\d\d$/.test(m[1])) return ok(m[1], m[2]);
  // the airline's three letters, as trackers show it
  m = /^([A-Z]{3}) ?0*(\d{1,4}) ?[A-Z]?$/.exec(s);
  if (m && iataAirline(m[1])) return ok(iataAirline(m[1]), m[2]);
  // the airline's name
  m = /^([A-Z][A-Z0-9 ]*?) ?0*(\d{1,4})$/.exec(s);
  if (m) return ok(NAMES[m[1].replace(/[^A-Z0-9]/g, '').toLowerCase()] ?? NAMES[m[1].replace(/ (AIRWAYS|AIRLINES|AIR)$/, '').replace(/[^A-Z0-9]/g, '').toLowerCase()] ?? null, m[2]);
  return null;
}
