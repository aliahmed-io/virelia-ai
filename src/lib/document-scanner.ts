export type ScanResult = "clean" | "infected" | "unavailable";

function configuration() {
  try {
    const url = new URL(process.env.DOCUMENT_SCANNER_URL ?? "");
    const token = process.env.DOCUMENT_SCANNER_TOKEN ?? "";
    const localTest = process.env.FH_SYNTHETIC_E2E === "1" && !process.env.VERCEL &&
      url.protocol === "http:" && ["127.0.0.1", "::1", "[::1]"].includes(url.hostname);
    if ((url.protocol !== "https:" && !localTest) || url.username || url.password ||
      url.search || url.hash || token.length < 32) return null;
    return { url, token };
  } catch {
    return null;
  }
}

export function scannerConfigured() {
  return configuration() !== null;
}

export async function scanDocument(bytes: Buffer): Promise<ScanResult> {
  const config = configuration();
  if (!config) return "unavailable";
  try {
    const response = await fetch(config.url, {
      method: "POST",
      body: new Uint8Array(bytes),
      headers: { Authorization: `Bearer ${config.token}`, "Content-Type": "application/octet-stream" },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    await response.body?.cancel();
    if (response.status === 204) return "clean";
    if (response.status === 422) return "infected";
  } catch {
    // Uploads fail closed when the scanner cannot make a determination.
  }
  return "unavailable";
}
