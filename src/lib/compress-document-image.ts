const MAX_EDGE = 2400;
const MIN_BYTES = 512 * 1024;

export function canCompressDocumentImage(file: File) {
  return /\.jpe?g$/i.test(file.name) && file.size >= MIN_BYTES;
}

export async function compressDocumentImage(file: File): Promise<File> {
  if (!canCompressDocumentImage(file)) return file;

  const image = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const ratio = Math.min(1, MAX_EDGE / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * ratio));
    canvas.height = Math.max(1, Math.round(image.height * ratio));
    try {
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Image processing unavailable");
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
      if (!blob || blob.type !== "image/jpeg" || blob.size === 0) throw new Error("Image encoding failed");
      if (blob.size >= file.size) return file;
      return new File([blob], file.name, { type: blob.type, lastModified: file.lastModified });
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  } finally {
    image.close();
  }
}
