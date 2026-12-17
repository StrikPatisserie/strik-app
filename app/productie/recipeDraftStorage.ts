// A tab keeps its own drafts across reloads. Account and editor are part of every key.
export function recipeDraftKey(accountId: string | undefined, ...parts: string[]) {
  return accountId ? ["strik-recept-v1", accountId, ...parts].map(encodeURIComponent).join(":") : "";
}

export function readRecipeDraft<T>(key: string): T | null {
  if (!key) return null;
  try {
    const raw = window.sessionStorage.getItem(key);
    return raw ? JSON.parse(raw) as T : null;
  } catch {
    return null;
  }
}

export function writeRecipeDraft<T>(key: string, value: T): boolean {
  if (!key) return false;
  try {
    window.sessionStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function clearRecipeDraft(key: string) {
  try {
    if (key) window.sessionStorage.removeItem(key);
  } catch {
    // Storage may have been disabled since the draft was written.
  }
}
