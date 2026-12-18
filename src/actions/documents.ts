"use server";

import { getCurrentUser } from "@/lib/auth";
import { deletePatientDocument } from "@/lib/data";
import { DOCUMENT_CHUNK_BYTES, DOCUMENT_MAX_BYTES, documentFormat, type PatientDocumentSummary } from "@/lib/document-files";
import { DocumentStorageError, savePatientDocumentPart } from "@/lib/patient-documents";
import { revalidatePath } from "next/cache";

export interface DocumentActionResult {
  error?: string;
  success?: boolean;
  document?: PatientDocumentSummary;
  nextOffset?: number;
}

export async function uploadDocumentAction(
  locale: string,
  _prevState: DocumentActionResult | null,
  formData: FormData
): Promise<DocumentActionResult> {
  const ar = locale === "ar";
  const user = await getCurrentUser();
  if (!user || user.role !== "PATIENT") {
    return { error: ar ? "يجب تسجيل الدخول أولاً" : "Authentication required" };
  }

  const title = String(formData.get("title") ?? "").trim();
  const categoryRaw = String(formData.get("category") ?? "");
  const file = formData.get("file");
  if (!title) {
    return { error: ar ? "يرجى إدخال اسم أو وصف للمستند" : "Please provide a document title or description" };
  }
  if (!(file instanceof File) || file.size === 0) {
    return { error: ar ? "يرجى اختيار ملف لرفعه" : "Please select a file to upload" };
  }

  const uploadId = String(formData.get("uploadId") ?? "") || undefined;
  const totalBytes = Number(formData.get("totalBytes") ?? file.size);
  const offset = Number(formData.get("offset") ?? 0);
  if (file.size > DOCUMENT_MAX_BYTES || totalBytes > DOCUMENT_MAX_BYTES) {
    return { error: ar ? "حجم الملف يتجاوز 10 ميجابايت" : "File size exceeds 10 MB" };
  }
  if (title.length > 200 || file.name.length > 255 || !Number.isSafeInteger(totalBytes) ||
      !Number.isSafeInteger(offset) || offset < 0 || offset + file.size > totalBytes ||
      (uploadId
        ? !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(uploadId) || file.size > DOCUMENT_CHUNK_BYTES
        : offset !== 0 || totalBytes !== file.size)) {
    return { error: ar ? "بيانات المستند غير صالحة" : "Invalid document upload" };
  }

  const format = documentFormat(file.name);
  if (!format) {
    return { error: ar ? "صيغة الملف غير مدعومة" : "Unsupported file format" };
  }

  const categories = ["prescription", "lab", "radiology", "report", "other"] as const;
  const category = categories.find((candidate) => candidate === categoryRaw) ?? "other";

  try {
    const result = await savePatientDocumentPart({
      userId: user.userId, sessionVersion: user.version, title, category, fileName: file.name, fileType: format.fileType,
      mimeType: format.mimeType, totalBytes, part: new Uint8Array(await file.arrayBuffer()), uploadId, offset,
    });
    if ("invalidFormat" in result) {
      return { error: ar ? "محتوى الملف لا يطابق نوعه." : "The file contents do not match its format." };
    }
    if ("scanFailure" in result) {
      return { error: result.scanFailure === "infected"
        ? (ar ? "لم يجتز الملف فحص الأمان." : "The file did not pass the security scan.")
        : (ar ? "فحص الأمان غير متاح حالياً. حاول مرة أخرى لاحقاً." : "File scanning is unavailable. Try again later.") };
    }
    if (result.document) revalidatePath(ar ? "/ar/portal" : "/en/portal");
    return { success: true, ...result };
  } catch (error) {
    if (error instanceof DocumentStorageError && error.reason === "quota") {
      return { error: ar ? "مساحة سجل المريض ممتلئة (50 ميجابايت)." : "Your 50 MB patient storage is full." };
    }
    if (error instanceof DocumentStorageError && error.reason === "busy") {
      return { error: ar ? "يوجد رفع جارٍ. انتظر حتى يكتمل أو تنتهي مهلته." :
        "Another upload is in progress. Wait for it to finish or expire." };
    }
    return { error: ar ? "تعذر حفظ المستند، حاول مرة أخرى." : "Could not save the document. Please try again." };
  }
}

export async function deleteDocumentAction(locale: string, documentId: string): Promise<DocumentActionResult> {
  const ar = locale === "ar";
  const user = await getCurrentUser();
  if (!user || user.role !== "PATIENT") {
    return { error: ar ? "يجب تسجيل الدخول أولاً" : "Authentication required" };
  }

  try {
    if (!(await deletePatientDocument(documentId, user.userId))) throw new Error("Document not found");
    revalidatePath(ar ? "/ar/portal" : "/en/portal");
    return { success: true };
  } catch {
    return { error: ar ? "حدث خطأ أثناء حذف المستند" : "Could not delete the document." };
  }
}
