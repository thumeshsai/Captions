import type { StoredImageRecord } from "./imageStore";

export const IMAGE_ACCEPT = "image/png,image/jpeg,image/webp,image/gif,.png,.jpg,.jpeg,.webp,.gif";
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const EXT_TO_MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif" };

function extOf(name: string): string { const i = name.lastIndexOf("."); return i >= 0 ? name.slice(i + 1).toLowerCase() : ""; }
function cleanName(fileName: string): string { return fileName.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() || "Image"; }

export function validateImageFile(file: File): { ok: true; mimeType: string } | { ok: false; error: string } {
  const ext = extOf(file.name);
  const mime = file.type || EXT_TO_MIME[ext] || "";
  if (!/^image\/(png|jpeg|webp|gif)$/.test(mime)) return { ok: false, error: "Unsupported image format. Use PNG, JPG, WEBP, or GIF." };
  if (file.size <= 0) return { ok: false, error: "Image file is empty." };
  if (file.size > MAX_IMAGE_BYTES) return { ok: false, error: `Image is too large (${Math.ceil(file.size / 1024 / 1024)}MB). Max 5MB.` };
  return { ok: true, mimeType: mime };
}

export async function readImageAsset(file: File): Promise<Omit<StoredImageRecord, "id" | "createdAt">> {
  const v = validateImageFile(file);
  if (!v.ok) throw new Error(v.error);
  const data = await file.arrayBuffer();
  if (data.byteLength < 4) throw new Error("Image file appears corrupted.");
  return { name: cleanName(file.name), mimeType: v.mimeType, fileName: file.name, sizeBytes: file.size, data };
}
