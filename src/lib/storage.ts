import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { unzipSync } from "fflate";
import { RegistryError } from "@/lib/errors";

const PDF = "application/pdf";
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_REQUEST_BYTES = MAX_FILE_BYTES + 128 * 1024;

function absolutePath(filePath: string) {
  if (!/^[\da-f-]{36}\.(pdf|docx)$/.test(filePath)) {
    throw new RegistryError(404, "The file could not be found.");
  }
  return resolve(process.env.UPLOAD_DIR || "uploads", filePath);
}

export async function saveFile(bytes: Uint8Array, extension: "pdf" | "docx") {
  const filePath = `${randomUUID()}.${extension}`;
  await mkdir(resolve(process.env.UPLOAD_DIR || "uploads"), { recursive: true });
  try {
    await writeFile(absolutePath(filePath), bytes, { flag: "wx", mode: 0o600 });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") await removeFile(filePath);
    throw error;
  }
  return filePath;
}

export async function removeFile(filePath: string) {
  try {
    await unlink(absolutePath(filePath));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      console.error("Unable to remove a registry upload:", error);
    }
  }
}

export async function loadFile(filePath: string) {
  try {
    return await readFile(absolutePath(filePath));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      throw new RegistryError(404, "The file could not be found.");
    }
    throw error;
  }
}

export async function readUpload(request: Request) {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data;") || !request.body) {
    throw new RegistryError(400, "Choose a PDF or DOCX file to upload.");
  }
  if (Number(request.headers.get("content-length")) > MAX_REQUEST_BYTES) {
    throw new RegistryError(413, "Choose a file of 10 MB or less.");
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_REQUEST_BYTES) {
      await reader.cancel().catch(() => {});
      throw new RegistryError(413, "Choose a file of 10 MB or less.");
    }
    chunks.push(value);
  }

  const form = await new Response(Buffer.concat(chunks), {
    headers: { "Content-Type": contentType },
  }).formData().catch(() => {
    throw new RegistryError(400, "The upload could not be read. Please choose the file again.");
  });
  const file = form.get("file");
  if (!(file instanceof File) || !file.size) {
    throw new RegistryError(400, "Choose a PDF or DOCX file to upload.");
  }
  if (file.size > MAX_FILE_BYTES) throw new RegistryError(413, "Choose a file of 10 MB or less.");

  const originalName = file.name.split(/[\\/]/).pop()?.replace(/[\u0000-\u001F\u007F]/g, "");
  const extension = originalName?.split(".").pop()?.toLowerCase();
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (originalName && originalName.length <= 240) {
    if (extension === "pdf" && Buffer.from(bytes.subarray(0, 5)).toString("ascii") === "%PDF-") {
      return { extension, mimeType: PDF, originalName, bytes } as const;
    }
    if (extension === "docx" && isWordDocument(bytes)) {
      return { extension, mimeType: DOCX, originalName, bytes } as const;
    }
  }
  throw new RegistryError(415, "Choose a valid PDF or DOCX document with a filename under 241 characters.");
}

function isWordDocument(bytes: Uint8Array) {
  const entries = new Set<string>();
  try {
    unzipSync(bytes, {
      filter(entry) {
        entries.add(entry.name);
        return false;
      },
    });
    return entries.has("[Content_Types].xml") && entries.has("word/document.xml");
  } catch {
    return false;
  }
}
