/** Returns `next` only when it is a path on this site; anything else could send people elsewhere. */
export function safeNextPath(next: string | null | undefined): string | null {
  // Browsers drop tabs and newlines in addresses, so "/<tab>/evil.com" would read as "//evil.com"
  if (!next || !/^\/(?![/\\])/.test(next) || /[\u0000-\u001f]/.test(next)) return null;
  return next;
}
