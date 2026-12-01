export function parseProjectUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;

  const url = URL.parse(trimmed);
  return url && !url.username && !url.password ? url.href : null;
}
