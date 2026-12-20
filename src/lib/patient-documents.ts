import { Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { prisma } from "./prisma";
import { DOCUMENT_QUOTA_BYTES, matchesDocumentFormat, type PatientDocumentSummary } from "./document-files";
import { scanDocument } from "./document-scanner";
import { deletePatientDocumentObject, patientDocumentObjectPath, storePatientDocumentObject } from "./patient-document-objects";

const summaryFields = {
  id: true, title: true, category: true, fileType: true,
  fileName: true, fileSize: true, createdAt: true,
  scannedAt: true,
} as const;

function summarize(row: Prisma.PatientDocumentGetPayload<{ select: typeof summaryFields }>): PatientDocumentSummary {
  return {
    ...row,
    category: row.category as PatientDocumentSummary["category"],
    fileType: row.fileType as PatientDocumentSummary["fileType"],
    createdAt: row.createdAt.toISOString(),
    scannedAt: row.scannedAt?.toISOString() ?? null,
  };
}

export async function listPatientDocuments(userId: string) {
  const rows = await prisma.patientDocument.findMany({
    where: { userId },
    select: summaryFields,
    orderBy: { createdAt: "desc" },
  });
  return rows.map(summarize);
}

export async function deletePatientDocument(id: string, userId: string) {
  return prisma.$transaction(async (tx) => {
    const [record] = await tx.$queryRaw<{ fileUrl: string }[]>`
      SELECT "fileUrl" FROM "PatientDocument" WHERE id = ${id} AND "userId" = ${userId} FOR UPDATE
    `;
    if (!record) return false;
    const pathname = patientDocumentObjectPath(record.fileUrl);
    if (pathname) await deletePatientDocumentObject(pathname);
    await tx.patientDocument.delete({ where: { id, userId } });
    return true;
  }, { timeout: 15000 });
}

export async function deletePatientDocumentObjectsForAccount(tx: Prisma.TransactionClient, userId: string) {
  const documents = await tx.$queryRaw<{ fileUrl: string }[]>`
    SELECT "fileUrl" FROM "PatientDocument" WHERE "userId" = ${userId} FOR UPDATE
  `;
  const paths = documents.map(({ fileUrl }) => patientDocumentObjectPath(fileUrl))
    .filter((path): path is string => path !== null);
  if (paths.length) await deletePatientDocumentObject(paths);
}

export class DocumentStorageError extends Error {
  constructor(readonly reason: "quota" | "interrupted" | "format" | "busy") {
    super(reason);
  }
}

type DocumentPart = {
  userId: string;
  sessionVersion: number;
  title: string;
  category: PatientDocumentSummary["category"];
  fileType: PatientDocumentSummary["fileType"];
  fileName: string;
  mimeType: string;
  totalBytes: number;
  part: Uint8Array;
  uploadId?: string;
  offset: number;
};

export async function savePatientDocumentPart(input: DocumentPart) {
  const { userId, sessionVersion, uploadId, offset, part, totalBytes, mimeType, ...metadata } = input;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 15 * 60 * 1000);
  if (offset === 0) {
    await prisma.patientDocumentUpload.deleteMany({ where: { expiresAt: { lte: now } } });
  }

  return prisma.$transaction(async (tx) => {
    // Serialize uploads and quota calculations for this account across function instances.
    const owner = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "User"
      WHERE id = ${userId} AND role = 'PATIENT' AND "isActive" AND NOT "isDeceased"
        AND "sessionVersion" = ${sessionVersion}
      FOR UPDATE
    `;
    if (!owner.length) throw new DocumentStorageError("interrupted");

    if (uploadId) {
      const alreadySaved = await tx.patientDocument.findFirst({
        where: { id: uploadId, userId },
        select: summaryFields,
      });
      if (alreadySaved) return { document: summarize(alreadySaved) };
    }

    const nextOffset = offset + part.length;
    if (offset === 0 || nextOffset === totalBytes) {
      const { _sum } = await tx.patientDocument.aggregate({ where: { userId }, _sum: { fileSize: true } });
      if ((_sum.fileSize ?? 0) + totalBytes > DOCUMENT_QUOTA_BYTES) throw new DocumentStorageError("quota");
    }

    let previous: Uint8Array = new Uint8Array();
    if (uploadId) {
      const staged = await tx.patientDocumentUpload.findUnique({
        where: { userId },
        select: { id: true, offset: true, totalBytes: true, expiresAt: true, bytes: nextOffset === totalBytes },
      });
      const current = staged?.id === uploadId && staged.expiresAt > now ? staged : null;
      if (staged && staged.id !== uploadId && staged.expiresAt > now) {
        throw new DocumentStorageError("busy");
      }
      if (current?.totalBytes === totalBytes && current.offset >= nextOffset) {
        return { nextOffset: current.offset };
      }
      if (offset > 0 && (!current || current.totalBytes !== totalBytes || current.offset !== offset)) {
        throw new DocumentStorageError("interrupted");
      }
      if (offset > 0 && current?.bytes) previous = current.bytes;
    }

    if (uploadId && nextOffset < totalBytes) {
      if (offset === 0) {
        await tx.patientDocumentUpload.upsert({
          where: { userId },
          create: { userId, id: uploadId, offset: nextOffset, totalBytes, expiresAt, bytes: new Uint8Array(part) },
          update: { id: uploadId, offset: nextOffset, totalBytes, expiresAt, bytes: new Uint8Array(part) },
        });
      } else {
        await tx.$executeRaw`
          UPDATE "PatientDocumentUpload"
          SET bytes = bytes || ${Buffer.from(part)}, "offset" = ${nextOffset}, "expiresAt" = ${expiresAt}
          WHERE "userId" = ${userId}
        `;
      }
      return { nextOffset };
    }

    const bytes = Buffer.concat([previous, part]);
    if (bytes.length !== totalBytes) throw new DocumentStorageError("interrupted");
    if (!matchesDocumentFormat(metadata.fileName, bytes)) {
      if (uploadId) await tx.patientDocumentUpload.deleteMany({ where: { userId, id: uploadId } });
      return { invalidFormat: true as const };
    }
    const scan = await scanDocument(bytes);
    if (scan !== "clean") {
      if (uploadId) await tx.patientDocumentUpload.deleteMany({ where: { userId, id: uploadId } });
      return { scanFailure: scan };
    }
    const id = uploadId ?? randomUUID();
    const fileUrl = process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN
      ? await storePatientDocumentObject(`${userId}/${id}`, bytes, mimeType)
      : `data:${mimeType};base64,${bytes.toString("base64")}`;
    const row = await tx.patientDocument.create({
      data: {
        ...metadata, userId, fileSize: totalBytes,
        id, fileUrl,
        scannedAt: new Date(),
      },
      select: summaryFields,
    });
    if (uploadId) await tx.patientDocumentUpload.deleteMany({ where: { userId, id: uploadId } });
    return { document: summarize(row) };
  }, { timeout: 30000 });
}
