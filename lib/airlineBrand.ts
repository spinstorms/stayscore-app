/** each big airline's own colour, dark enough for white words on it: its page wears it (Oliver, 2 Jan 2027: "using our color palette ... a lot better",
 *  and the palette's second rule: somebody's brand keeps its own colours). Not the lighter colour of its routes on the globe */
// prettier-ignore
const BRAND: Record<string, string> = {
  UA: '#0A2C8C', AA: '#0B2F5B', DL: '#0B2F57', WN: '#26409E', CZ: '#00529B', MU: '#0B2A6F', FR: '#073590', CA: '#A81019', '6E': '#0A1E8A', TK: '#B80A0C', U2: '#B84300',
  LA: '#1B0088', AS: '#01426A', B6: '#003876', LH: '#05164D', EK: '#B00E22', NH: '#13448F', QR: '#5C0632', BA: '#0A2F80', KE: '#0A4F8F', HU: '#A8151B', AF: '#002157',
  '3U': '#A81019', AC: '#A80F17', ZH: '#A01B22', AI: '#7A1630', CX: '#00595B', SQ: '#14284B', JL: '#A80010', QF: '#B50A12', SK: '#0B1E6B', MF: '#0A4A8F', A3: '#0E2F66',
  KL: '#00659A', IB: '#A6121D', SV: '#0B5138', ET: '#0B6337', AV: '#A81019', LX: '#A81019', OS: '#A80F19', AT: '#A01830', AM: '#0B2343', VN: '#005F6E', AY: '#0B1560',
  LO: '#11397E', TP: '#0B6342', MS: '#00205B', SN: '#141B4D', CM: '#0B3F7D', AZ: '#0A4796', NZ: '#151515', CI: '#6A2C5B', AR: '#0B4F8A', MH: '#0B2F6B', BR: '#00603A',
  RJ: '#3A2A22', UX: '#0A3F8C', TG: '#4B2177', GA: '#00506B', WY: '#0C5460', OU: '#0B3F8A', KQ: '#9E121B', HA: '#3F1F6B', ME: '#0B5138', FJ: '#4A3222', UL: '#0B2F6B',
  VS: '#A80F2D', RO: '#0B2F80', SA: '#0B2F6B',
};
export const airlineColour = (code: string): string => BRAND[code] ?? '#0B6E73';
/** red and orange airlines: our orange button would vanish on them, so there the main button is white */
export const warmColour = (hex: string): boolean => { const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; return r > 90 && r > b * 1.5 && r > g * 1.8; };
