// A random mark for one saved state of a report. Not a secret: it only tells two states apart. crypto.randomUUID is
// not used because browsers offer it on secure addresses only, and the editor makes these too.
export function newRevision(): string {
  const part = () => Math.random().toString(36).slice(2, 12).padEnd(10, "0");
  return part() + part();
}
