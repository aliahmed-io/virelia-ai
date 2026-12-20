import { beforeEach, describe, expect, it, vi } from "vitest";
import { deletePatientDocument, savePatientDocumentPart } from "../src/lib/patient-documents";

const { tx, remove, purge } = vi.hoisted(() => ({
  tx: {
    $queryRaw: vi.fn(),
    $executeRaw: vi.fn(),
    patientDocument: { create: vi.fn(), aggregate: vi.fn(), findFirst: vi.fn(), delete: vi.fn() },
    patientDocumentUpload: { findUnique: vi.fn(), deleteMany: vi.fn(), upsert: vi.fn() },
  },
  remove: vi.fn(),
  purge: vi.fn(),
}));

const { scanDocument } = vi.hoisted(() => ({ scanDocument: vi.fn() }));
vi.mock("../src/lib/document-scanner", () => ({ scanDocument }));

vi.mock("../src/lib/prisma", () => ({
  prisma: {
    $transaction: (work: (transaction: typeof tx) => unknown) => work(tx),
    patientDocument: { deleteMany: remove },
    patientDocumentUpload: { deleteMany: purge },
  },
}));

const metadata = {
  userId: "patient-1",
  sessionVersion: 0,
  title: "Lab result",
  category: "lab",
  fileType: "PDF",
  fileName: "result.pdf",
  mimeType: "application/pdf",
} as const;

describe("Patient document storage", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    tx.$queryRaw.mockResolvedValue([{ id: metadata.userId }]);
    tx.patientDocument.aggregate.mockResolvedValue({ _sum: { fileSize: 0 } });
    tx.patientDocument.findFirst.mockResolvedValue(null);
    scanDocument.mockResolvedValue("clean");
  });

  it("rejects an upload when the database write fails", async () => {
    tx.patientDocument.create.mockRejectedValueOnce(new Error("Database unavailable"));
    const pdf = Buffer.from("%PDF-1.7\n%%EOF");
    await expect(savePatientDocumentPart({
      ...metadata, offset: 0, totalBytes: pdf.length, part: pdf,
    })).rejects.toThrow("Database unavailable");
  });

  it("rejects data with a PDF extension if its assembled contents are not a PDF", async () => {
    const bytes = Buffer.from("not a PDF");
    await expect(savePatientDocumentPart({
      ...metadata, offset: 0, totalBytes: bytes.length, part: bytes,
    })).resolves.toEqual({ invalidFormat: true });
    expect(tx.patientDocument.create).not.toHaveBeenCalled();
  });

  it.each(["infected", "unavailable"])("does not persist a document when the scan reports %s", async (status) => {
    scanDocument.mockResolvedValue(status);
    const bytes = Buffer.from("%PDF-1.7\n%%EOF");
    await expect(savePatientDocumentPart({
      ...metadata, uploadId: "test-upload", offset: 0, totalBytes: bytes.length, part: bytes,
    })).resolves.toEqual({ scanFailure: status });
    expect(tx.patientDocument.create).not.toHaveBeenCalled();
    expect(tx.patientDocumentUpload.deleteMany).toHaveBeenCalledWith({ where: { userId: metadata.userId, id: "test-upload" } });
    expect(scanDocument).toHaveBeenCalledWith(bytes);
  });

  it("enforces quota before accepting the upload", async () => {
    tx.patientDocument.aggregate.mockResolvedValue({ _sum: { fileSize: 50 * 1024 * 1024 } });
    await expect(savePatientDocumentPart({
      ...metadata, offset: 0, totalBytes: 1, part: new Uint8Array([1]),
    })).rejects.toMatchObject({ reason: "quota" });
    expect(tx.patientDocument.create).not.toHaveBeenCalled();
  });

  it("resumes from a received chunk without overwriting accepted bytes", async () => {
    tx.patientDocumentUpload.findUnique.mockResolvedValue({ id: "upload", offset: 2, totalBytes: 4, expiresAt: new Date(Date.now() + 60000) });
    await expect(savePatientDocumentPart({
      ...metadata, uploadId: "upload", offset: 0, totalBytes: 4, part: new Uint8Array([1, 2]),
    })).resolves.toEqual({ nextOffset: 2 });
    expect(tx.patientDocumentUpload.upsert).not.toHaveBeenCalled();
  });

  it("deletes only documents owned by the signed-in patient", async () => {
    tx.$queryRaw.mockResolvedValueOnce([]);
    expect(await deletePatientDocument("doc-1", "patient-2")).toBe(false);
    expect(tx.$queryRaw.mock.calls[0]?.slice(1)).toEqual(["doc-1", "patient-2"]);
    expect(tx.patientDocument.delete).not.toHaveBeenCalled();
  });
});
