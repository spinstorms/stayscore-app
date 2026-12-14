/**
 * Where the passenger terminals are at the big airports (the airport's own point in lib/airports.ts is often between
 * the runways). Used by the landed flight board's "Airport map" pill, which zooms in close enough for Apple's and
 * Google's indoor and 3D building detail. Points are the terminal buildings to within a few hundred metres; an
 * airport that isn't listed falls back to its own point.
 *
 * Keys: IATA code, then the terminal as the flight API gives it ("5", "2E", "3") or "" for the main building.
 */
type P = [number, number];
const T: Record<string, Record<string, P>> = {
  LHR: { '': [51.4723, -0.488], '2': [51.4699, -0.4528], '3': [51.4714, -0.4566], '4': [51.4594, -0.4462], '5': [51.4723, -0.488] },
  LGW: { '': [51.1537, -0.1821], N: [51.1621, -0.1773], S: [51.1563, -0.1608] },
  MAN: { '': [53.3622, -2.2731] },
  // Leifsstöð, the terminal: the airport's own point is between the runways, and the close-up there was empty tarmac
  // that read as sea in the dark (Oliver's Duo 12 Dec)
  KEF: { '': [63.9957, -22.6238] },
  DUB: { '': [53.4273, -6.2436], '1': [53.4273, -6.2436], '2': [53.4262, -6.2393] },
  CDG: { '': [49.0046, 2.571], '1': [49.0147, 2.542], '2': [49.0046, 2.571], '2E': [49.0046, 2.571], '2F': [49.0081, 2.5714], '3': [49.0136, 2.5643] },
  AMS: { '': [52.3105, 4.7683] },
  FRA: { '': [50.0508, 8.5714], '1': [50.0508, 8.5714], '2': [50.0515, 8.587] },
  MUC: { '': [48.3537, 11.7861], '1': [48.3537, 11.7748], '2': [48.3537, 11.7861] },
  ZRH: { '': [47.4502, 8.562] },
  MAD: { '': [40.4916, -3.5933], '4': [40.4916, -3.5933], '4S': [40.4993, -3.5876], '1': [40.4676, -3.5701] },
  BCN: { '': [41.2889, 2.0733], '1': [41.2889, 2.0733], '2': [41.3031, 2.0772] },
  FCO: { '': [41.798, 12.247], '1': [41.8003, 12.2524], '3': [41.798, 12.247] },
  IST: { '': [41.262, 28.742] },
  DXB: { '': [25.2493, 55.3523], '1': [25.248, 55.3605], '3': [25.2493, 55.3523] },
  DOH: { '': [25.2611, 51.6138] },
  AUH: { '': [24.4423, 54.6498], A: [24.4423, 54.6498] },
  SIN: { '': [1.3612, 103.9898], '1': [1.3612, 103.9898], '2': [1.3554, 103.989], '3': [1.3555, 103.9864], '4': [1.3378, 103.9832] },
  BKK: { '': [13.69, 100.7501] },
  HKG: { '': [22.3134, 113.9146], '1': [22.3134, 113.9146] },
  HND: { '': [35.5437, 139.769], '1': [35.5491, 139.7845], '2': [35.5509, 139.7882], '3': [35.5437, 139.769] },
  NRT: { '': [35.772, 140.3926], '1': [35.772, 140.3926], '2': [35.7737, 140.3858] },
  ICN: { '': [37.4491, 126.4506], '1': [37.4491, 126.4506], '2': [37.4688, 126.4339] },
  SYD: { '': [-33.9361, 151.1663], '1': [-33.9361, 151.1663] },
  MLE: { '': [4.1918, 73.529] },
  DPS: { '': [-8.7467, 115.1668] },
  JFK: { '': [40.6441, -73.7822], '1': [40.6432, -73.7898], '4': [40.6441, -73.7822], '5': [40.6455, -73.7766], '7': [40.6489, -73.7826], '8': [40.6471, -73.7895] },
  EWR: { '': [40.6895, -74.1745], A: [40.6873, -74.1828], B: [40.6907, -74.1777], C: [40.6927, -74.1733] },
  LAX: { '': [33.9425, -118.4081], B: [33.9425, -118.4081] },
  SFO: { '': [37.6164, -122.3866], I: [37.6164, -122.3866] },
  ORD: { '': [41.9786, -87.9048], '5': [41.9744, -87.8916] },
  ATL: { '': [33.6404, -84.4437] },
  MIA: { '': [25.7953, -80.2901] },
  YYZ: { '': [43.6814, -79.6116], '1': [43.6814, -79.6116], '3': [43.6908, -79.6235] },
};

/** The arrival terminal's point, else the airport's main terminal, else null (the caller uses the airport's own point). */
export function terminalPoint(code?: string | null, terminal?: string | null): { lat: number; lng: number } | null {
  const a = code ? T[code.trim().toUpperCase()] : undefined;
  if (!a) return null;
  const t = (terminal || '').toUpperCase().replace(/^TERMINAL\s*/, '').replace(/^T(?=\w)/, '').trim();
  const p = a[t] ?? a[t.charAt(0)] ?? a[''];
  return p ? { lat: p[0], lng: p[1] } : null;
}
