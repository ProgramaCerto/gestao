const PREFIX_V3 = "pc.seg3_";
const PREFIX_V2 = "pc.seg2_";
const PREFIX_DOT_SEG = "pc.seg_";
const PREFIX_UNDERSCORE_SEG = "pc_seg_";
const LEGACY_PREFIX_SEC = "pc_sec_";

// Alfabeto completo com letras minúsculas, maiúsculas, números e símbolos distintos
const CHARS =
  "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*()_+-=[]{}|;:,.<>?/~'\"\\ ";

const LEGACY_CHARS =
  "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*()_+-=[]{}|;:,.<>?/~ ";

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

function buildDerangedSubstitutionMap(alphabet: string, seed = 42913): {
  encode: Map<string, string>;
  decode: Map<string, string>;
} {
  const orig = alphabet.split("");
  const arr = alphabet.split("");
  let s = seed;

  for (let i = arr.length - 1; i > 0; i--) {
    s = (s * 9301 + 49297) % 233280;
    const j = Math.floor((s / 233280) * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }

  // Garante que nenhum caractere mapeie para si mesmo (derangement completo 1-para-1)
  for (let i = 0; i < arr.length; i++) {
    if (arr[i] === orig[i]) {
      const swapWith = (i + 1) % arr.length;
      const tmp = arr[i];
      arr[i] = arr[swapWith];
      arr[swapWith] = tmp;
    }
  }

  const encode = new Map<string, string>();
  const decode = new Map<string, string>();
  for (let i = 0; i < orig.length; i++) {
    encode.set(orig[i], arr[i]);
    decode.set(arr[i], orig[i]);
  }

  return { encode, decode };
}

const LEGACY_SHUFFLED = buildShuffledAlphabet(LEGACY_CHARS, 8741);
const V3_MAPS = buildDerangedSubstitutionMap(CHARS, 42913);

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

function getMatchedPrefix(val: string): string | null {
  if (val.startsWith(PREFIX_V3)) return PREFIX_V3;
  if (val.startsWith(PREFIX_V2)) return PREFIX_V2;
  if (val.startsWith(PREFIX_DOT_SEG)) return PREFIX_DOT_SEG;
  if (val.startsWith(PREFIX_UNDERSCORE_SEG)) return PREFIX_UNDERSCORE_SEG;
  if (val.startsWith(LEGACY_PREFIX_SEC)) return LEGACY_PREFIX_SEC;
  return null;
}

export function isScrambledPassword(val: string | null | undefined): boolean {
  if (!val || typeof val !== "string") return false;
  return getMatchedPrefix(val) !== null;
}

export function isLatestScrambleFormat(val: string | null | undefined): boolean {
  if (!val || typeof val !== "string") return false;
  return val.startsWith(PREFIX_V3);
}

/**
 * Embaralhamento determinístico caractere por caractere (V3):
 * Cada letra minúscula, letra maiúscula, número e símbolo possui seu próprio
 * caractere correspondente único e fixo em uma tabela mista 1-para-1.
 * Caracteres fora do conjunto ASCII imprimível são preservados sem perda via «hex».
 */
export function scramblePassword(plain: string | null | undefined): string {
  if (!plain || typeof plain !== "string") return "";
  if (isScrambledPassword(plain)) return plain;

  let out = "";
  for (const ch of plain) {
    const mapped = V3_MAPS.encode.get(ch);
    if (mapped !== undefined) {
      out += mapped;
    } else {
      const cp = ch.codePointAt(0);
      out += cp !== undefined ? `«${cp.toString(16)}»` : ch;
    }
  }

  return PREFIX_V3 + out;
}

function descrambleSingleLayer(cipher: string): string {
  if (cipher.startsWith(PREFIX_V3)) {
    const raw = cipher.slice(PREFIX_V3.length);
    let out = "";
    let i = 0;
    while (i < raw.length) {
      if (raw[i] === "«") {
        const endIdx = raw.indexOf("»", i + 1);
        if (endIdx !== -1) {
          const hex = raw.slice(i + 1, endIdx);
          const cp = parseInt(hex, 16);
          if (!Number.isNaN(cp) && cp >= 0 && cp <= 0x10ffff) {
            out += String.fromCodePoint(cp);
            i = endIdx + 1;
            continue;
          }
        }
      }
      const ch = raw[i];
      out += V3_MAPS.decode.get(ch) ?? ch;
      i += 1;
    }
    return out;
  }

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

  const matchedLegacyPrefix = cipher.startsWith(PREFIX_DOT_SEG)
    ? PREFIX_DOT_SEG
    : cipher.startsWith(PREFIX_UNDERSCORE_SEG)
    ? PREFIX_UNDERSCORE_SEG
    : cipher.startsWith(LEGACY_PREFIX_SEC)
    ? LEGACY_PREFIX_SEC
    : null;

  if (!matchedLegacyPrefix) {
    return cipher;
  }

  const raw = cipher.slice(matchedLegacyPrefix.length);
  let out = "";
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    const shuffIdx = LEGACY_SHUFFLED.indexOf(ch);
    if (shuffIdx !== -1) {
      const origIdx = (shuffIdx - i * 3 - 17) % LEGACY_CHARS.length;
      const positiveIdx = (origIdx + LEGACY_CHARS.length * 1000) % LEGACY_CHARS.length;
      out += LEGACY_CHARS[positiveIdx];
    } else {
      out += ch;
    }
  }

  return out;
}

export function descramblePassword(cipher: string | null | undefined): string {
  if (!cipher || typeof cipher !== "string") return "";

  let current = cipher.replace(/[\r\n]+$/g, "");
  if (!isScrambledPassword(current) && isScrambledPassword(current.trim())) {
    current = current.trim();
  }

  for (let depth = 0; depth < 4; depth++) {
    if (!isScrambledPassword(current)) break;
    const decoded = descrambleSingleLayer(current);
    if (decoded === current) break;
    current = decoded;
  }

  return current;
}

export function passwordsMatch(
  storedPassword: string | null | undefined,
  inputPassword: string | null | undefined
): boolean {
  if (!storedPassword || !inputPassword) return false;

  const plainStored = descramblePassword(storedPassword);
  const plainInput = isScrambledPassword(inputPassword)
    ? descramblePassword(inputPassword)
    : inputPassword;

  if (plainStored === inputPassword) return true;
  if (plainStored && plainStored === plainInput) return true;
  if (storedPassword === scramblePassword(inputPassword)) return true;
  if (storedPassword === inputPassword) return true;

  const nfcStored = plainStored.normalize("NFC");
  const nfcInput = plainInput.normalize("NFC");
  if (nfcStored === nfcInput) return true;

  const trimmedStored = nfcStored.trim();
  const trimmedInput = nfcInput.trim();
  if (trimmedStored.length > 0 && trimmedStored === trimmedInput) return true;

  return false;
}
