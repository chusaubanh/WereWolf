// Shared by the browser and the server: no node imports. 31 symbols, no 0/O/1/I/L: 12 of them are about 59.5 bits.
export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 12;
const LIMIT = 256 - (256 % CODE_ALPHABET.length); // bytes at or above this would bias the modulo

const fillRandom = (bytes: Uint8Array) => crypto.getRandomValues(bytes);

// Rejection sampling: no modulo bias. `fill` is injectable so tests can prove it.
export function generateCode(fill: (bytes: Uint8Array) => Uint8Array = fillRandom) {
  let code = "";
  while (code.length < CODE_LENGTH) {
    for (const byte of fill(new Uint8Array(CODE_LENGTH * 2))) {
      if (byte < LIMIT && code.length < CODE_LENGTH) code += CODE_ALPHABET[byte % CODE_ALPHABET.length];
    }
  }
  return code;
}

export const formatCode = (code: string) => code.match(/.{1,4}/g)?.join("-") ?? code;

// Strict: only the alphabet is accepted, so a typed 0/O/1/I/L is rejected rather than guessed.
export function normalizeCode(input: unknown) {
  if (typeof input !== "string") return null;
  const code = input.toUpperCase().replace(/[\s-]+/g, "");
  return code.length === CODE_LENGTH && [...code].every((char) => CODE_ALPHABET.includes(char)) ? code : null;
}

// 32 random bytes as base64url: exactly 43 characters.
export function generateToken(fill: (bytes: Uint8Array) => Uint8Array = fillRandom) {
  return btoa(String.fromCharCode(...fill(new Uint8Array(32)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export const isHostToken = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);
export const isOpId = (value: unknown): value is string => typeof value === "string" && /^[\w-]{1,128}$/.test(value);
