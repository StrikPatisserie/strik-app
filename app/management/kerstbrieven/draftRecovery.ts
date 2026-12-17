type WorkingCopy = { text: string; baseUpdatedAt: string };
const pending = new Map<string, WorkingCopy>();

export function readWorkingCopy(key: string): WorkingCopy | undefined {
  const cached = pending.get(key);
  if (cached) return cached;
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return;
    const value = JSON.parse(raw);
    if (typeof value?.text === "string" && typeof value.baseUpdatedAt === "string") return value;
  } catch {
    // The editor can still use the in-memory copy if browser storage is unavailable.
  }
}

export function keepWorkingCopy(key: string, text: string, baseUpdatedAt: string) {
  const copy = { text, baseUpdatedAt };
  pending.set(key, copy);
  try {
    sessionStorage.setItem(key, JSON.stringify(copy));
    return true;
  } catch {
    return false;
  }
}

export function clearWorkingCopy(key: string, confirmedText: string) {
  if (readWorkingCopy(key)?.text.trim() !== confirmedText.trim()) return;
  pending.delete(key);
  try { sessionStorage.removeItem(key); } catch { /* Storage is optional. */ }
}
