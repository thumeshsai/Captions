/**
 * Hash a file for in-memory transcription cache keys.
 * Uses SHA-256 when Web Crypto is available; falls back to a simple fingerprint.
 */
export async function hashFile(file: File): Promise<string> {
  const subtle = globalThis.crypto?.subtle;

  if (subtle) {
    try {
      // Read in 4MB slices to avoid a single huge ArrayBuffer copy where possible.
      const chunkSize = 4 * 1024 * 1024;
      const parts: Uint8Array[] = [];
      for (let offset = 0; offset < file.size; offset += chunkSize) {
        const slice = file.slice(offset, Math.min(file.size, offset + chunkSize));
        const buf = await slice.arrayBuffer();
        parts.push(new Uint8Array(buf));
      }

      // Concatenate for digest; 200MB max is acceptable for local-first app.
      const total = parts.reduce((sum, part) => sum + part.byteLength, 0);
      const joined = new Uint8Array(total);
      let pos = 0;
      for (const part of parts) {
        joined.set(part, pos);
        pos += part.byteLength;
      }

      const digest = await subtle.digest("SHA-256", joined);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    } catch {
      // Fall through to fingerprint.
    }
  }

  return `${file.name}:${file.size}:${file.lastModified}`;
}
