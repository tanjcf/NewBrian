/** Split file preview text into visual lines without leftover carriage returns. */
export function splitFilePreviewLines(content: string): string[] {
  return String(content ?? "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
}
