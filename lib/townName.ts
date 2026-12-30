/** airport names start with the town ("London Heathrow", "Bangkok Suvarnabhumi"); some towns are two words or more
 *  (30 Dec 2026: Los Angeles to Sydney was called "Los to Sydney") */
const LONG = ['Rio de Janeiro', 'Ho Chi Minh', 'Salt Lake City', 'Palma de Mallorca', 'Dar es Salaam', 'West Palm Beach', 'Santiago de Compostela', 'Jerez de la Frontera', 'Santa Cruz de Tenerife', 'Oklahoma City', 'Kansas City', 'Mexico City', 'Panama City', 'Kuwait City', 'Quebec City', 'Guatemala City', 'Atlantic City', 'North Las Vegas', 'North Myrtle Beach'];
const PAIRS = ['Le Mans', 'Gran Canaria', 'Buenos Aires', 'Tel Aviv', 'Hong Kong', 'Kuala Lumpur', 'Phnom Penh', 'Siem Reap', 'Luang Prabang', 'Da Nang', 'Da Lat', 'Nha Trang', 'Phu Quoc', 'Koh Samui', 'Ko Samui', 'Chiang Mai', 'Chiang Rai', 'Surat Thani', 'Khon Kaen', 'Udon Thani', 'Ubon Ratchathani', 'Hua Hin', 'Bora Bora', 'Montego Bay', 'Kota Kinabalu', 'Kota Bharu', 'Johor Bahru', 'Labuan Bajo', 'Addis Ababa', 'Palm Springs', 'Long Beach', 'Cedar Rapids', 'Baton Rouge', 'Little Rock', 'Ponta Delgada', 'Ras Al', 'Nakhon Si'];
/** words that are never a town by themselves */
const FIRST = new Set(['los', 'las', 'la', 'le', 'les', 'san', 'santa', 'santo', 'são', 'sao', 'st', 'st.', 'saint', 'new', 'port', 'porto', 'puerto', 'fort', 'el', 'al', 'abu', 'cape', 'cabo', 'punta', 'great', 'grand', 'key', 'south', 'north', 'west', 'east', 'colorado', 'ile', 'isla']);

export function townName(airport: string): string {
  const name = airport.split(/[,(]/)[0].trim(), low = name.toLowerCase();
  const known = [...LONG, ...PAIRS].find((c) => low.startsWith(c.toLowerCase()) && !/[\p{L}]/u.test(low.charAt(c.length)));
  if (known === 'Ras Al' || known === 'Nakhon Si') return name.split(/\s+/).slice(0, 3).join(' ');
  if (known) return name.slice(0, known.length);
  const w = name.split(/\s+/);
  // the city of Porto, and not Porto Alegre
  if (w.length > 1 && FIRST.has(w[0].toLowerCase()) && !/^porto (francisco|airport)/.test(low)) return `${w[0]} ${w[1]}`;
  return w[0] || airport;
}
