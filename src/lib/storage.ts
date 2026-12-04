import { randomUUID } from "crypto";
import { mkdir, readFile, unlink, writeFile } from "fs/promises";
import path from "path";

export const MAX_FILE_BYTES = 20 * 1024 * 1024; // 20 MB per file
export const MAX_FILES_PER_UPLOAD = 10;

/** Images we are willing to render inline. Everything else (incl. SVG/HTML) is always served as a download. */
export const INLINE_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp", "image/avif"]);

const uploadDir = () => path.resolve(process.env.UPLOAD_DIR ?? path.join(process.cwd(), "uploads"));

function pathFor(key: string) {
  // Keys are UUIDs we generate; reject anything else so a key can never escape the upload dir.
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(key)) throw new Error("Invalid storage key");
  return path.join(uploadDir(), key);
}

export async function saveFile(file: File) {
  const key = randomUUID();
  await mkdir(uploadDir(), { recursive: true });
  await writeFile(pathFor(key), Buffer.from(await file.arrayBuffer()));
  return key;
}

export function readStoredFile(key: string) {
  return readFile(pathFor(key));
}

export async function removeFiles(keys: string[]) {
  await Promise.all(keys.map((k) => unlink(pathFor(k)).catch(() => undefined)));
}
