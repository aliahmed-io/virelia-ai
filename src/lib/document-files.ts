import type { PatientDocumentItem } from "./mock-data";

const MiB = 1024 * 1024;
export const DOCUMENT_MAX_BYTES = 10 * MiB;
export const DOCUMENT_CHUNK_BYTES = 3 * MiB;
export const DOCUMENT_QUOTA_BYTES = 50 * MiB;

export type PatientDocumentSummary = Omit<PatientDocumentItem, "userId" | "fileUrl"> & { scannedAt: string | null };

const formats = {
  jpg: ["IMAGE", "image/jpeg"], jpeg: ["IMAGE", "image/jpeg"],
  png: ["IMAGE", "image/png"], webp: ["IMAGE", "image/webp"], gif: ["IMAGE", "image/gif"],
  pdf: ["PDF", "application/pdf"], doc: ["WORD", "application/msword"],
  docx: ["WORD", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
} as const;

export function documentFormat(fileName: string) {
  const extension = fileName.split(".").pop()?.toLowerCase() ?? "";
  if (!fileName.includes(".") || !Object.hasOwn(formats, extension)) return null;
  const [fileType, mimeType] = formats[extension as keyof typeof formats];
  return { extension, fileType, mimeType };
}

/** Identify common format signatures. This check does not scan files for malware. */
export function matchesDocumentFormat(fileName: string, bytes: Buffer) {
  const startsWith = (signature: number[]) => bytes.subarray(0, signature.length).equals(Buffer.from(signature));
  const ascii = (start: number, end: number) => bytes.toString("ascii", start, end);
  switch (documentFormat(fileName)?.extension) {
    case "pdf":
      return /^%PDF-[12]\.\d/.test(ascii(0, 8)) && bytes.subarray(-1024).includes("%%EOF");
    case "jpeg":
    case "jpg":
      return startsWith([0xff, 0xd8, 0xff]) && bytes.subarray(-2).equals(Buffer.from([0xff, 0xd9]));
    case "png":
      return startsWith([137, 80, 78, 71, 13, 10, 26, 10]) && ascii(12, 16) === "IHDR" &&
        bytes.subarray(-8, -4).equals(Buffer.from("IEND"));
    case "gif":
      return /^(GIF87a|GIF89a)$/.test(ascii(0, 6)) && bytes.at(-1) === 0x3b;
    case "webp":
      return bytes.length >= 20 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP" &&
        bytes.readUInt32LE(4) === bytes.length - 8;
    case "doc":
      return startsWith([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]) &&
        bytes.includes(Buffer.from("WordDocument\0", "utf16le"));
    case "docx":
      return startsWith([0x50, 0x4b, 3, 4]) && bytes.includes(Buffer.from([0x50, 0x4b, 5, 6])) &&
        bytes.includes("[Content_Types].xml") && bytes.includes("word/document.xml");
    default:
      return false;
  }
}
