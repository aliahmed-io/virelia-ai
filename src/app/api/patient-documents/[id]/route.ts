import { getCurrentUser } from "@/lib/auth";
import { documentFormat } from "@/lib/document-files";
import { prisma } from "@/lib/prisma";
import { patientDocumentObjectPath, readPatientDocumentObject } from "@/lib/patient-document-objects";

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
  if (!format) return new Response(null, { status: 415, headers: privateHeaders });
  const objectPath = patientDocumentObjectPath(document.fileUrl);
  let stream: ReadableStream<Uint8Array> | null;
  if (objectPath) {
    try {
      stream = await readPatientDocumentObject(objectPath);
    } catch {
      return new Response(null, { status: 503, headers: privateHeaders });
    }
    if (!stream) return new Response(null, { status: 404, headers: privateHeaders });
  } else {
    const payload = /^data:[^,;]+;base64,([A-Za-z0-9+/=]+)$/.exec(document.fileUrl)?.[1];
    if (!payload) return new Response(null, { status: 415, headers: privateHeaders });
    const bytes = Buffer.from(payload, "base64");
    stream = new ReadableStream({
      start(controller) {
        controller.enqueue(bytes);
        controller.close();
      },
    });
  }

  const inline = format.fileType === "IMAGE" && new URL(request.url).searchParams.get("preview") === "1";
  const name = encodeURIComponent(document.fileName).replace(/[!'()*]/g, (character) =>
    "%" + character.charCodeAt(0).toString(16).toUpperCase(),
  );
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
