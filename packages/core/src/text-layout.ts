/** Strip simple HTML from TipTap / rich fields into plain text. */
export function htmlToPlainText(value: string): string {
  if (!value) return '';
  return value
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/\s*p\s*>/gi, '\n')
    .replace(/<\/\s*div\s*>/gi, '\n')
    .replace(/<\/\s*li\s*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function wrapTextLines(
  text: string,
  maxWidthPx: number,
  fontSizePx: number,
  avgCharFactor: number
): string[] {
  const plain = text.replace(/\r\n/g, '\n');
  if (!plain) return [];

  const avg = Math.max(1, fontSizePx * avgCharFactor);
  const maxChars = Math.max(8, Math.floor(maxWidthPx / avg));
  const lines: string[] = [];

  for (const paragraph of plain.split('\n')) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = '';
    for (const word of words) {
      const next = current ? `${current} ${word}` : word;
      if (next.length <= maxChars) {
        current = next;
      } else {
        if (current) lines.push(current);
        if (word.length <= maxChars) {
          current = word;
        } else {
          // Hard-break long tokens
          let rest = word;
          while (rest.length > maxChars) {
            lines.push(rest.slice(0, maxChars));
            rest = rest.slice(maxChars);
          }
          current = rest;
        }
      }
    }
    if (current) lines.push(current);
  }

  return lines;
}
