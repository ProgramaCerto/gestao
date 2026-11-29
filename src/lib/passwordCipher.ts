const PREFIX_V2 = "pc.seg2_";
const PREFIX = "pc.seg_";
const LEGACY_PREFIX = "pc_sec_";

const CHARS = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*()_+-=[]{}|;:,.<>?/~ ";

function buildShuffledAlphabet(alphabet: string, seed = 8741): string {
  const arr = alphabet.split("");
  let s = seed;
  for (let i = arr.length - 1; i > 0; i--) {
    s = (s * 9301 + 49297) % 233280;
    const j = Math.floor((s / 233280) * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr.join("");
}

const SHUFFLED = buildShuffledAlphabet(CHARS, 8741);

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(b64url: string): Uint8Array {
  let b64 = b64url.replace(/-/g, "+").replace(/_/g, "/");
  while (b64.length % 4 !== 0) {
    b64 += "=";
  }
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function keystreamByte(index: number): number {
  return ((index * 73 + 157) ^ ((index * 29 + 43) & 0xff)) & 0xff;
}

export function isScrambledPassword(val: string | null | undefined): boolean {
  if (!val || typeof val !== "string") return false;
  return (
    val.startsWith(PREFIX_V2) ||
    val.startsWith(PREFIX) ||
    val.startsWith(LEGACY_PREFIX)
  );
}

export function isLatestScrambleFormat(val: string | null | undefined): boolean {
  if (!val || typeof val !== "string") return false;
  return val.startsWith(PREFIX_V2);
}

export function scramblePassword(plain: string | null | undefined): string {
  if (!plain || typeof plain !== "string") return "";
  if (isScrambledPassword(plain)) return plain;

  const encoder = new TextEncoder();
  const rawBytes = encoder.encode(plain);
  const masked = new Uint8Array(rawBytes.length);

  for (let i = 0; i < rawBytes.length; i++) {
    const rotated = (rawBytes[i] + ((i * 11 + 37) & 0xff)) & 0xff;
    masked[i] = rotated ^ keystreamByte(i);
  }

  return PREFIX_V2 + bytesToBase64Url(masked);
}

export function descramblePassword(cipher: string | null | undefined): string {
  if (!cipher || typeof cipher !== "string") return "";

  if (cipher.startsWith(PREFIX_V2)) {
    const encoded = cipher.slice(PREFIX_V2.length);
    if (!encoded) return "";
    try {
      const masked = base64UrlToBytes(encoded);
      const rawBytes = new Uint8Array(masked.length);
      for (let i = 0; i < masked.length; i++) {
        const rotated = masked[i] ^ keystreamByte(i);
        rawBytes[i] = (rotated - ((i * 11 + 37) & 0xff) + 256) & 0xff;
      }
      const decoder = new TextDecoder();
      return decoder.decode(rawBytes);
    } catch {
      return "";
    }
  }

  const matchedLegacyPrefix = cipher.startsWith(PREFIX)
    ? PREFIX
    : cipher.startsWith(LEGACY_PREFIX)
    ? LEGACY_PREFIX
    : null;

  if (!matchedLegacyPrefix) {
    return cipher;
  }

  const raw = cipher.slice(matchedLegacyPrefix.length);
  let out = "";
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    const shuffIdx = SHUFFLED.indexOf(ch);
    if (shuffIdx !== -1) {
      const origIdx = (shuffIdx - (i * 3) - 17) % CHARS.length;
      const positiveIdx = (origIdx + CHARS.length * 1000) % CHARS.length;
      out += CHARS[positiveIdx];
    } else {
      out += ch;
    }
  }

  return out;
}

export function passwordsMatch(
  storedPassword: string | null | undefined,
  inputPassword: string | null | undefined
): boolean {
  if (!storedPassword || !inputPassword) return false;

  if (descramblePassword(storedPassword) === inputPassword) return true;
  if (storedPassword === scramblePassword(inputPassword)) return true;
  if (storedPassword === inputPassword) return true;

  return false;
}
