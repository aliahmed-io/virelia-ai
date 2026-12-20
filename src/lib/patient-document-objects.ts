import { del, get, put } from "@vercel/blob";

const prefix = "private-blob:";

export function patientDocumentObjectPath(reference: string) {
  return reference.startsWith(prefix) ? reference.slice(prefix.length) : null;
}

export async function storePatientDocumentObject(id: string, bytes: Buffer, mimeType: string) {
  const pathname = `patient-documents/${id}`;
  await put(pathname, bytes, {
    access: "private",
    allowOverwrite: true,
    contentType: mimeType,
    cacheControlMaxAge: 60,
  });
  return prefix + pathname;
}

export async function readPatientDocumentObject(pathname: string) {
  const result = await get(pathname, { access: "private", useCache: false });
  return result?.statusCode === 200 ? result.stream : null;
}

export async function deletePatientDocumentObject(pathname: string | string[]) {
  await del(pathname);
}
