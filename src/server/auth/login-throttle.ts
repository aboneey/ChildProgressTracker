export function createLoginThrottle(limit: number, windowMs: number) {
  const hits = new Map<string, number[]>();

  function recent(key: string, now: number): number[] {
    return (hits.get(key) ?? []).filter((at) => now - at < windowMs);
  }

  return {
    blocked(key: string, now: number): boolean {
      const attempts = recent(key, now);
      hits.set(key, attempts);
      return attempts.length >= limit;
    },
    record(key: string, now: number): void {
      const attempts = recent(key, now);
      attempts.push(now);
      hits.set(key, attempts);
    },
    clear(key: string): void {
      hits.delete(key);
    },
  };
}

export const loginThrottle = createLoginThrottle(8, 15 * 60 * 1000);
