/** The busiest airports in the world, busiest first: the airport, millions of passengers, and the year they were counted in. From
 *  Airports Council International and the airports' own published figures, read 2 Jan 2027. */
export const BIG_AIRPORTS: readonly (readonly [code: string, millions: number, year: number])[] = [
  ['ATL', 106.3, 2025], ['DXB', 95.2, 2025], ['HND', 91.7, 2025], ['DFW', 85.7, 2025], ['PVG', 85.0, 2025], ['ORD', 84.9, 2025], ['LHR', 84.5, 2025], ['IST', 84.4, 2025],
  ['CAN', 83.6, 2025], ['DEN', 82.4, 2025], ['DEL', 78.1, 2025], ['ICN', 74.1, 2025], ['LAX', 73.7, 2025], ['CDG', 72.0, 2025], ['PEK', 70.7, 2025], ['SIN', 70.0, 2025],
  ['AMS', 68.8, 2025], ['MAD', 68.1, 2025], ['SZX', 66.5, 2025], ['KUL', 63.4, 2025], ['FRA', 63.2, 2025], ['BKK', 62.9, 2025], ['JFK', 62.6, 2025], ['HKG', 61.0, 2025],
  ['MCO', 57.7, 2025], ['BCN', 57.5, 2025], ['TFU', 56.7, 2025], ['BOM', 55.5, 2025], ['MIA', 55.3, 2025], ['LAS', 55.0, 2025], ['CGK', 55.0, 2025], ['SFO', 54.5, 2025],
  ['DOH', 54.3, 2025], ['PKX', 53.6, 2025], ['CLT', 53.6, 2025], ['JED', 53.4, 2025], ['SEA', 52.7, 2025], ['MNL', 52.0, 2025], ['PHX', 51.6, 2025], ['FCO', 50.9, 2025],
  ['HGH', 50.5, 2025], ['SHA', 50.2, 2025], ['CKG', 50.1, 2025], ['KMG', 49.7, 2025], ['XIY', 48.5, 2025], ['SAW', 48.4, 2025], ['IAH', 48.1, 2025], ['TPE', 47.8, 2025],
  ['YYZ', 47.3, 2025], ['GRU', 47.2, 2025], ['EWR', 47.0, 2025], ['BOG', 45.5, 2025], ['MEX', 44.6, 2025], ['BLR', 43.8, 2025], ['MUC', 43.4, 2025], ['SVO', 43.4, 2025],
  ['LGW', 42.8, 2025], ['SYD', 42.5, 2025], ['BOS', 41.8, 2024], ['SGN', 39.8, 2024],
];
/** these were all counted in one year; below them the years differ, so no place is given */
export const RANKED = 50;
