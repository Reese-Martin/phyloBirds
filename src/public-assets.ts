/** Resolve canonical public paths when making requests, preserving metadata and artwork keys. */
export function publicAssetUrl(path: string): string {
  if (!path.startsWith('/') || path.startsWith('//')) return path;
  return `${import.meta.env.BASE_URL}${path.slice(1)}`;
}
