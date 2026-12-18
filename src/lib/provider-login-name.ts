export function providerDisplayName(value: string) {
  return value.normalize("NFKC").trim().replace(/\s+/g, " ");
}

export function providerLoginKey(value: string) {
  return providerDisplayName(value).toLowerCase();
}

export function validProviderLoginName(name: string) {
  return name.length >= 2 && name.length <= 120 && /\p{L}/u.test(name) &&
    /^[\p{L}\p{M}\p{N} ._'’&()-]+$/u.test(name);
}
