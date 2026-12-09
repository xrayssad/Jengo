/** Client-side checks for request attachments. The server checks again; these only save a wasted upload. */

export const MAX_ATTACHMENTS = 3;
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
export const ATTACH_ACCEPT = "image/jpeg,image/png,image/webp,application/pdf";
const EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp", ".pdf"];

export type AttachProblem = "" | "type" | "size" | "count";

export function attachmentProblem(file: { name: string; size: number }, already: number): AttachProblem {
  if (already >= MAX_ATTACHMENTS) return "count";
  const name = file.name.toLowerCase();
  if (!EXTENSIONS.some((ext) => name.endsWith(ext))) return "type";
  if (file.size > MAX_ATTACHMENT_BYTES) return "size";
  return "";
}

export function isPdfName(name: string) {
  return name.toLowerCase().endsWith(".pdf");
}
