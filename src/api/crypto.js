// Password hashing with PBKDF2-SHA256 via Web Crypto. A real backend would use
// argon2/bcrypt server-side; the shape (salt + iterations + hash) is the same.

const ITERATIONS = 120_000;
const enc = new TextEncoder();

const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const fromHex = (hex) => new Uint8Array(hex.match(/.{2}/g).map((h) => parseInt(h, 16)));

export function randomToken(bytes = 24) {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return toHex(arr);
}

async function derive(password, saltBytes, iterations) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: saltBytes, iterations },
    key,
    256,
  );
  return toHex(bits);
}

export async function hashPassword(password) {
  const salt = randomToken(16);
  const hash = await derive(password, fromHex(salt), ITERATIONS);
  return { algo: 'pbkdf2-sha256', iterations: ITERATIONS, salt, hash };
}

export async function verifyPassword(password, stored) {
  if (!stored?.salt || !stored?.hash) return false;
  const hash = await derive(password, fromHex(stored.salt), stored.iterations || ITERATIONS);
  // constant-time-ish comparison
  let diff = hash.length ^ stored.hash.length;
  for (let i = 0; i < hash.length; i += 1) diff |= hash.charCodeAt(i) ^ (stored.hash.charCodeAt(i) || 0);
  return diff === 0;
}
