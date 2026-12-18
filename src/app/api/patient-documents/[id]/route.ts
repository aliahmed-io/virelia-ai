import { getCurrentUser } from "@/lib/auth";
import { documentFormat } from "@/lib/document-files";
import { prisma } from "@/lib/prisma";

const privateHeaders = { "Cache-Control": "private, no-store" };

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getCurrentUser();
  if (!session || session.role !== "PATIENT") return new Response(null, { status: 401, headers: privateHeaders });

  const { id } = await context.params;
  const document = await prisma.patientDocument.findFirst({
    where: { id, userId: session.userId, scannedAt: { not: null } },
    select: { fileName: true, fileUrl: true },
  });
  if (!document) return new Response(null, { status: 404, headers: privateHeaders });

  const format = documentFormat(document.fileName);
  const payload = /^data:[^,;]+;base64,([A-Za-z0-9+/=]+)$/.exec(document.fileUrl)?.[1];
  if (!payload || !format) return new Response(null, { status: 415, headers: privateHeaders });

  const inline = format.fileType === "IMAGE" && new URL(request.url).searchParams.get("preview") === "1";
  const name = encodeURIComponent(document.fileName).replace(/[!'()*]/g, (character) =>
    "%" + character.charCodeAt(0).toString(16).toUpperCase(),
  );
  const bytes = Buffer.from(payload, "base64");
  let offset = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      const end = Math.min(bytes.length, offset + 64 * 1024);
      if (end > offset) controller.enqueue(bytes.subarray(offset, end));
      offset = end;
      if (offset === bytes.length) controller.close();
    },
  });
  return new Response(stream, {
    headers: {
      ...privateHeaders,
      "Content-Type": inline ? format.mimeType : "application/octet-stream",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="medical-document.${format.extension}"; filename*=UTF-8''${name}`,
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cross-Origin-Resource-Policy": "same-origin",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
