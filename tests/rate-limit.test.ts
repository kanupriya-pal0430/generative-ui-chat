import { expect, test } from 'vitest';
import { createRateLimiter, limitResponse } from '@/lib/rate-limit';

test('over the limit gives 429 with Retry-After, and other users are not affected', async () => {
  let now = 0;
  const allow = createRateLimiter(2, 0.5, () => now);
  const from = (ip: string) => new Request('http://x', { headers: { 'x-forwarded-for': ip } });
  expect(limitResponse(from('1.1.1.1'), allow)).toBeNull();
  expect(limitResponse(from('1.1.1.1'), allow)).toBeNull();
  const blocked = limitResponse(from('1.1.1.1'), allow)!;
  expect(blocked.status).toBe(429);
  expect(blocked.headers.get('Retry-After')).toBe('2');
  expect(limitResponse(from('2.2.2.2'), allow)).toBeNull();
  now = 2000;
  expect(limitResponse(from('1.1.1.1'), allow)).toBeNull();
});
