import { airlineCode } from './aircraft';

/**
 * Each airline's own main colour, for the flight boxes in Trips (Oliver, 27 Dec 2026: "it'd be cool if maybe the colour behind
 * the boxes was the airline colour"). Read from the logos in assets/airline-logos, darkened a little where white words need it.
 * A * means the colour is bright (easyJet, Scoot), so the words on it are dark.
 */
const COLOURS: Record<string, string> = {
  '1B': '#0E6B9C', '2I': '#B8353E', '2K': '#D10000', '2L': '#CF0329', '2U': '#CA132F', '3H': '#BB360C', '3K': '#FE5815*', '3O': '#C90F39', '3S': '#FFCE00*', '3V': '#F66300*', 
  '4C': '#2A0089', '4G': '#106CAA', '4I': '#F4901F*', '4Y': '#1D6BA3', '5F': '#22409A', '5J': '#2F6B9A', '5K': '#42B4E5*', '5N': '#330073', '5O': '#00539C', '5X': '#301506', 
  '5Y': '#002664', '6B': '#CD1216', '6D': '#436A8E', '6E': '#001B95', '6H': '#18559E', '6J': '#C6D800*', '6L': '#000000', '6Q': '#00529D', '6R': '#416996', '6T': '#CA191A', 
  '7C': '#F25A22*', '7G': '#060606', '7L': '#0054A5', '7W': '#CC1B15', '8F': '#3E7155', '8H': '#0E6B9C', '9V': '#AE0D17', 'A3': '#98AECE*', 'A4': '#EC7F59*', 'A5': '#002158', 
  'AA': '#0A3A6B', 'AC': '#CC142B', 'AD': '#062145', 'AF': '#051039', 'AG': '#00529C', 'AH': '#C72126', 'AI': '#CF0D27', 'AJ': '#7F4243', 'AK': '#D10000', 'AM': '#040C3F', 
  'AR': '#206E94', 'AS': '#003860', 'AT': '#C50832', 'AV': '#D10000', 'AY': '#0B1561', 'AZ': '#0A5C3F', 'B2': '#465DC9', 'B6': '#003877', 'B8': '#25235D', 'BA': '#1E3A7B', 
  'BC': '#1E398D', 'BF': '#0D53A2', 'BG': '#00783A', 'BI': '#F8E100*', 'BJ': '#0055A6', 'BL': '#324471', 'BR': '#00A750*', 'BT': '#152649', 'BW': '#6B2C80', 'BX': '#1E409B', 
  'BY': '#CC0D13', 'BZ': '#31A64D*', 'CA': '#000000', 'CC': '#004988', 'CD': '#CC1C05', 'CI': '#8A2A5B', 'CM': '#0061AA', 'CS': '#00A4E2*', 'CU': '#0050A4', 'CV': '#CF0034', 
  'CX': '#005E64', 'CY': '#083025', 'CZ': '#022050', 'D6': '#5362AD', 'D7': '#CC1C11', 'D8': '#CA1520', 'DD': '#EAB84A*', 'DE': '#000000', 'DG': '#46669F', 'DK': '#FE8E02*', 
  'DL': '#003D7A', 'DM': '#5A437B', 'DP': '#0B97D5*', 'DS': '#FF6700*', 'DT': '#C22E00', 'DV': '#0057A1', 'DY': '#CA1520', 'E4': '#029AD3*', 'E5': '#C90F39', 'E6': '#931851', 
  'E9': '#167268', 'EB': '#7E4698', 'EC': '#FF6700*', 'ED': '#231F20', 'EI': '#006573', 'EK': '#C82228', 'EN': '#00ABC0*', 'ET': '#C42427', 'EW': '#881C55', 'EY': '#BF8C13*', 
  'F3': '#532D6E', 'F9': '#0F6844', 'FB': '#C52225', 'FD': '#C8191A', 'FG': '#0863CB', 'FH': '#F88C1F*', 'FI': '#001B72', 'FJ': '#113F84', 'FR': '#073591', 'FV': '#CE1128', 
  'FX': '#2A007D', 'FY': '#F26619*', 'FZ': '#006597', 'G3': '#FF7020*', 'G4': '#01579C', 'G8': '#353380', 'G9': '#C90F39', 'GA': '#00677F', 'GB': '#49494A', 'GF': '#7F622B', 
  'GK': '#FE5815*', 'GL': '#C20F2B', 'GQ': '#2B4078', 'GR': '#153152', 'H2': '#59237F', 'H6': '#0BA427*', 'HA': '#413692', 'HD': '#000000', 'HF': '#086435', 'HP': '#174A77', 
  'HV': '#05D079*', 'HZ': '#002A5A', 'I2': '#CB1729', 'I3': '#A81511', 'I5': '#C8191A', 'IA': '#12470D', 'IB': '#C71A29', 'IK': '#146BA3', 'IO': '#0669B2', 'IR': '#1F2C52', 
  'IX': '#FF6523*', 'IZ': '#0046BA', 'J2': '#003468', 'J9': '#2B9CD8*', 'JJ': '#2A0089', 'JL': '#C8102E', 'JO': '#034EA2', 'JQ': '#FE5815*', 'JU': '#0F2D54', 'JW': '#006E9D', 
  'JX': '#41474C', 'K4': '#231F20', 'KC': '#2E4A8F', 'KE': '#051767', 'KG': '#4058AA', 'KL': '#00A1E4*', 'KQ': '#CC0F13', 'KS': '#830024', 'KU': '#20285D', 'KW': '#4A3287', 
  'KZ': '#001171', 'L6': '#39B64A*', 'LA': '#2A0089', 'LD': '#D00019', 'LG': '#006E8D', 'LH': '#0A1D3D', 'LL': '#00AADB*', 'LN': '#C8B075*', 'LO': '#252668', 'LP': '#2A0089', 
  'LS': '#C91F17', 'LU': '#2E3F79', 'LX': '#D00206', 'LY': '#1B3590', 'M4': '#153E9B', 'MB': '#2F6E8E', 'ME': '#3C6996', 'MH': '#3B689E', 'MM': '#C49479*', 'MP': '#163760', 
  'MQ': '#260E63', 'MS': '#00265E', 'MX': '#032146', 'N4': '#C91F2B', 'N7': '#223142', 'N8': '#005CAB', 'NE': '#666465', 'NH': '#223F9B', 'NI': '#2E2D2D', 'NP': '#1F3F77', 
  'NQ': '#0B308F', 'NT': '#3DB029*', 'NU': '#000000', 'NX': '#1E4483', 'NZ': '#231F20', 'O3': '#000000', 'OA': '#111941', 'OB': '#0D2B61', 'OD': '#C32556', 'OK': '#0F2C65', 
  'OM': '#255CA7', 'OO': '#1C4E9D', 'OQ': '#3CB1FF*', 'OR': '#CE1615', 'OS': '#CC1C06', 'OU': '#19386E', 'OZ': '#C8102E', 'P9': '#CD1116', 'PA': '#252F87', 'PC': '#CB191F', 
  'PD': '#231F20', 'PG': '#254AA6', 'PK': '#24503A', 'PO': '#003D81', 'PQ': '#04080F', 'PR': '#2F3C90', 'PT': '#1E2E5E', 'PY': '#FA5553*', 'PZ': '#2A0089', 'Q2': '#C0193B', 
  'Q8': '#0D6D90', 'QF': '#CE0019', 'QG': '#0B7738', 'QH': '#073972', 'QK': '#BE3325', 'QL': '#25763A', 'QP': '#5D0FDB', 'QR': '#5D0632', 'QS': '#00428A', 'QT': '#EF8076*', 
  'QU': '#F1AE0D*', 'QX': '#37ACCE*', 'QZ': '#C8191A', 'R7': '#D20101', 'RJ': '#C3B38C*', 'RO': '#1D4C8E', 'RQ': '#2268AD', 'RS': '#1DB999*', 'RV': '#A30B31', 'RX': '#250853', 
  'S7': '#C1D809*', 'SA': '#24438C', 'SB': '#004A90', 'SD': '#505EA0', 'SK': '#0002BF', 'SM': '#3D1063', 'SN': '#051447', 'SQ': '#00266C', 'SU': '#00539D', 'SV': '#016731', 
  'SZ': '#1F1343', 'T7': '#377075', 'TA': '#D10000', 'TB': '#CE1615', 'TG': '#370E63', 'TH': '#CB080A', 'TI': '#595858', 'TK': '#CA191B', 'TN': '#32CDD4*', 'TO': '#05D86F*', 
  'TP': '#CB171F', 'TR': '#FBE501*', 'TS': '#172B55', 'TW': '#6D665F', 'TX': '#0F3D88', 'TZ': '#FBE501*', 'U2': '#FF6700*', 'U6': '#BC0C2F', 'U8': '#213976', 'UA': '#0B2C78', 
  'UG': '#BF2E36', 'UK': '#BE9A54*', 'UO': '#CF0E14', 'UP': '#1E6AA4', 'UT': '#003393', 'UX': '#0868BD', 'V0': '#EE6B18*', 'V7': '#651F30', 'VA': '#5F259F', 'VF': '#CA1D11', 
  'VH': '#027085', 'VJ': '#CD0F15', 'VN': '#005F82', 'VR': '#030103', 'VS': '#C8102E', 'VT': '#CE0021', 'VY': '#FFCD00*', 'VZ': '#CE0511', 'W3': '#0D3F85', 'W6': '#B0298B', 
  'WB': '#025499', 'WF': '#00482D', 'WI': '#21449A', 'WK': '#002F87', 'WM': '#CA1F25', 'WN': '#314DB3', 'WS': '#004680', 'WX': '#7A634C', 'WY': '#B79A5B*', 'X3': '#CE1615', 
  'XC': '#CC1216', 'XK': '#00549D', 'XL': '#2A0089', 'XM': '#000000', 'XP': '#4D12A2', 'XQ': '#1A438B', 'XY': '#00BCB5*', 'Y4': '#242021', 'Y7': '#4454A2', 'YP': '#1B2C46', 
  'YU': '#2E66B3', 'YV': '#373234', 'YW': '#C9182F', 'Z2': '#C8191A', 'ZB': '#C81E20', 'ZE': '#C61F46', 'ZF': '#1E5379', 'ZG': '#00755C', 'ZL': '#003F74',
};

export type AirlineColour = { bg: string; brightInk: boolean };

/** null when we don't know the airline. */
export function airlineColour(carrier?: string | null): AirlineColour | null {
  const c = COLOURS[airlineCode(carrier || '')];
  return c ? { bg: c.slice(0, 7), brightInk: !c.endsWith('*') } : null;
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a: string, b: string, k: number) => {
  const y = rgb(b);
  return '#' + rgb(a).map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join('');
};

/**
 * The airline's colour as a soft tint, for the flight boxes in Trips: lilac for Thai, pale blue for KLM, pale pink for Emirates
 * (Oliver, 28 Dec 2026: "that purple for Thai Airlines is way too bright ... I don't think there should be any really deep
 * colors ... black is too dark"). Null for black and grey airlines: they get the sky blue of an airline we don't know.
 */
export function airlineTint(carrier: string | null | undefined, dark: boolean): { bg: string; line: string; ink: string; sub: string; accent: string } | null {
  const own = airlineColour(carrier);
  if (!own) return null;
  const v = rgb(own.bg);
  if (Math.max(...v) - Math.min(...v) < 28) return null;
  // navy and other very dark colours go grey when mixed with white: bring them up to a clear colour of the same hue first
  const top = Math.max(...v);
  const low = Math.min(...v);
  const clear = '#' + v.map((x) => Math.round(((x - low * 0.6) / (top - low * 0.6)) * Math.max(top, 170)).toString(16).padStart(2, '0')).join('');
  if (dark) return { bg: mix(clear, '#45413D', 0.66), line: 'rgba(255,255,255,0.22)', ink: '#FFFFFF', sub: mix(clear, '#FFFFFF', 0.78), accent: mix(clear, '#FFFFFF', 0.72) };
  return { bg: mix(clear, '#FFFFFF', 0.85), line: mix(clear, '#FFFFFF', 0.58), ink: mix(clear, '#0F1A20', 0.82), sub: mix(clear, '#1A262C', 0.68), accent: mix(clear, '#101A20', 0.45) };
}
