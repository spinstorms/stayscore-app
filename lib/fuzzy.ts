/**
 * Forgiving text search (Oliver, 5 Dec): "ritz carlton" finds "Ritz-Carlton", "ritc cartlon maldives" still finds The
 * Ritz-Carlton Maldives. Used only when the exact search finds nothing, so normal searches stay precise.
 */
export function normText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Edit distance with swapped neighbours counting as one (optimal string alignment), stopping early past max. */
export function closeEnough(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  const n = a.length;
  const m = b.length;
  let prev2: number[] = [];
  let prev = Array.from({ length: m + 1 }, (_, j) => j);
  for (let i = 1; i <= n; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= m; j++) {
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur.push(v);
      if (v < best) best = v;
    }
    if (best > max) return false;
    prev2 = prev;
    prev = cur;
  }
  return prev[m] <= max;
}

/** Does the text match the query, allowing missing hyphens/spaces and small typos in each word? */
export function fuzzyMatch(text: string, query: string): boolean {
  const q = normText(query);
  if (!q) return true;
  const t = normText(text);
  // from the start of a word only ("bali" must not find "jabali")
  if (` ${t}`.includes(` ${q}`)) return true;
  const words = t.split(' ');
  return q.split(' ').every((tok) => {
    if (tok.length <= 2) return words.some((w) => w.startsWith(tok));
    const max = tok.length >= 7 ? 2 : tok.length >= 4 ? 1 : 0;
    return words.some((w) => w.startsWith(tok) || (max > 0 && (closeEnough(tok, w, max) || (w.length > tok.length && closeEnough(tok, w.slice(0, tok.length), max)))));
  });
}
