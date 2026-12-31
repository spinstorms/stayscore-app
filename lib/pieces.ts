/** Cuts a long text into pieces of at most `size`, never through the middle of a character (an emoji is two halves). */
export function piecesOf(text: string, size = 1_000_000): string[] {
  const out: string[] = [];
  for (let at = 0; at < text.length; ) {
    let end = Math.min(text.length, at + size);
    const last = text.charCodeAt(end - 1);
    if (end < text.length && last >= 0xd800 && last <= 0xdbff && end - at > 1) end -= 1;
    out.push(text.slice(at, end));
    at = end;
  }
  return out;
}
