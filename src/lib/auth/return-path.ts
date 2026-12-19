const invalidPathCharacters = /[\\\p{Cc}]/u;

/** Keep login and signup on this site and avoid sending a session back to an auth page. */
export function safeNext(value: unknown): string {
  const fallback = "/dashboard";
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") ||
      invalidPathCharacters.test(value)) return fallback;
  try {
    const target = new URL(value, "https://portal.invalid");
    const path = decodeURIComponent(target.pathname);
    if (target.origin !== "https://portal.invalid" || /^\/(?:\/|login(?:\/|$)|signup(?:\/|$)|auth(?:\/|$)|api(?:\/|$)|_next(?:\/|$))/i.test(path)
        || invalidPathCharacters.test(path)) return fallback;
    return target.pathname + target.search + target.hash;
  } catch {
    return fallback;
  }
}

export function authLink(path: "/login" | "/signup", next: string, demo?: string) {
  const params = new URLSearchParams();
  if (demo) params.set("demo", demo);
  const destination = safeNext(next);
  if (destination !== "/dashboard") params.set("next", destination);
  return path + (params.size ? "?" + params.toString() : "");
}
