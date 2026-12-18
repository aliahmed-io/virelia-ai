import { normalizeDigits } from "./national-id";

export function normalizeProviderWhatsApp(value: string) {
  const digits = normalizeDigits(value).replace(/[\s()\-]/g, "").replace(/^\+|^00/, "");
  return /^01[0125]\d{8}$/.test(digits) ? `20${digits.slice(1)}` : digits;
}
