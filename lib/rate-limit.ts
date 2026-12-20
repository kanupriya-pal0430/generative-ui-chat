/**
 * Token bucket: each user has `size` tokens, and gets `perSecond` new ones.
 * It allows a short burst but not constant heavy use.
 * In memory, so it counts per server process. Use Redis for many servers.
 */
export function createRateLimiter(size: number, perSecond: number, now = Date.now) {
  const buckets = new Map<string, { tokens: number; at: number }>();
  return (user: string): { ok: true } | { ok: false; retryAfter: number } => {
    const time = now();
    const old = buckets.get(user) ?? { tokens: size, at: time };
    const tokens = Math.min(size, old.tokens + ((time - old.at) / 1000) * perSecond);
    if (buckets.size > 10_000) buckets.clear(); // a simple guard against endless growth
    if (tokens < 1) {
      buckets.set(user, { tokens, at: time });
      return { ok: false, retryAfter: Math.ceil((1 - tokens) / perSecond) };
    }
    buckets.set(user, { tokens: tokens - 1, at: time });
    return { ok: true };
  };
}

/** Returns a 429 response when this caller is over the limit, otherwise null. */
export function limitResponse(request: Request, allow: ReturnType<typeof createRateLimiter>): Response | null {
  // On Vercel this header is set by the platform. Behind another proxy, check that it cannot be faked.
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'local';
  const limit = allow(ip);
  if (limit.ok) return null;
  return Response.json(
    { error: `Too many requests. Try again in ${limit.retryAfter} seconds.` },
    { status: 429, headers: { 'Retry-After': String(limit.retryAfter) } },
  );
}
