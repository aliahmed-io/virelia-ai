export function normalizeDigits(value: string): string {
  return value.replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 15));
}

export function normalizeNationalId(value: string): string {
  return normalizeDigits(value).replace(/[\s\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "");
}
