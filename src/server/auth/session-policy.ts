export function sessionExpired(input: {
  createdAt: Date;
  lastSeenAt: Date;
  now: Date;
  idleMs: number;
  maxMs: number;
}): boolean {
  if (input.now.getTime() - input.lastSeenAt.getTime() >= input.idleMs) {
    return true;
  }
  return input.now.getTime() - input.createdAt.getTime() >= input.maxMs;
}
