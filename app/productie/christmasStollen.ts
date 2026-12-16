export const STOL_ARTICLE = "155830";

/** Bake-it sometimes truncates both .950 and .951 to .95. The printed product
 * size can resolve that prefix, but an unknown or conflicting size cannot. */
export function stolSubcode(label: string, suffix?: string): "950" | "951" | undefined {
  const match = label.trim().match(/^(?:(?:luxe\s+)?kerst\s*stol\s*(?:·\s*)?)?(groot|klein)\b/i);
  const size = match && (match[1].toLowerCase() === "groot" ? "950" : "951");
  if (!suffix || suffix === "95") return size || undefined;
  if (suffix === "950" || suffix === "951") return !size || suffix === size ? suffix : undefined;
}
