const SAFE_PROTOCOLS = new Set(["http:", "https:", "mailto:"]);

/** Accepts http(s), mailto, in-page hashes, and site-relative paths. */
export function isSafeUrl(value: string): boolean {
  if (value.startsWith("#") || value.startsWith("/") || value.startsWith("?")) {
    return !value.includes("\\") && !/^\/\//.test(value);
  }
  try {
    const url = new URL(value);
    return SAFE_PROTOCOLS.has(url.protocol);
  } catch {
    return false;
  }
}

export function isSafeImageSrc(value: string): boolean {
  if (value === "") return true;
  if (value.startsWith("data:image/")) {
    return !/data:image\/svg/i.test(value) && value.length <= 200_000;
  }
  return isSafeUrl(value) && !value.startsWith("mailto:");
}
