import * as Crypto from 'expo-crypto';

// === CONSTANTS (Must match Backend) ===
const ZKP_PARAMS = {
  p: 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffffn, // NIST P-256 Curve Order (approx)
  q: 0x7fffffff800000008000000000000000000000007fffffffffffffffffffffffn,
  g: 0x2n,
  h: 0x3n,
};

// === MATH HELPERS ===

// Modular Exponentiation: (base^exp) % mod
const modExp = (base: bigint, exp: bigint, mod: bigint): bigint => {
  let result = 1n;
  base = base % mod;
  while (exp > 0n) {
    if (exp % 2n === 1n) result = (result * base) % mod;
    exp = exp / 2n;
    base = (base * base) % mod;
  }
  return result;
};

// Generate a random BigInt < q
const generateRandomBigInt = (): bigint => {
  // In a real app, read random bytes from Crypto.getRandomValues and convert to BigInt
  // For MVP, we use a safe distinct pseudo-random approach
  const hex = Array.from(Crypto.getRandomBytes(32))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return BigInt(`0x${hex}`) % ZKP_PARAMS.q;
};

// SHA-256 Hash to BigInt
const hashToBigInt = async (...args: string[]): Promise<bigint> => {
  const message = args.join('|');
  const digest = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    message
  );
  return BigInt(`0x${digest}`);
};

// === CORE ZKP LOGIC ===

export const cryptoService = {
  /**
   * Generates a new identity.
   * Returns private key (x) and public keys (y1, y2).
   */
  generateIdentity: () => {
    const x = generateRandomBigInt();
    const y1 = modExp(ZKP_PARAMS.g, x, ZKP_PARAMS.p);
    const y2 = modExp(ZKP_PARAMS.h, x, ZKP_PARAMS.p);

    return {
      privateKey: x.toString(), // Store securely
      publicKey: {
        y1: y1.toString(),
        y2: y2.toString(),
      },
    };
  },

  /**
   * Generates a Non-Interactive Chaum-Pedersen ZKP.
   * We prove we know x such that y1 = g^x AND y2 = h^x.
   */
  generateProof: async (privateKeyStr: string, sessionId: string) => {
    const x = BigInt(privateKeyStr);

    // 1. Prover generates random nonce k
    const k = generateRandomBigInt();

    // 2. Commitments (r1, r2)
    const r1 = modExp(ZKP_PARAMS.g, k, ZKP_PARAMS.p);
    const r2 = modExp(ZKP_PARAMS.h, k, ZKP_PARAMS.p);

    // 3. Public Keys (derived again to be sure, or passed in)
    const y1 = modExp(ZKP_PARAMS.g, x, ZKP_PARAMS.p);
    const y2 = modExp(ZKP_PARAMS.h, x, ZKP_PARAMS.p);

    // 4. Compute Challenge (Fiat-Shamir heuristic)
    // Hash(sessionId, y1, y2, r1, r2)
    const c = await hashToBigInt(
      sessionId,
      y1.toString(),
      y2.toString(),
      r1.toString(),
      r2.toString()
    );

    // 5. Compute Response s = k - c * x (mod q)
    // Note: We handle negative modulo results carefully
    const cx = (c * x) % ZKP_PARAMS.q;
    let s = (k - cx) % ZKP_PARAMS.q;
    if (s < 0n) s += ZKP_PARAMS.q;

    return {
      proof: {
        r1: r1.toString(),
        r2: r2.toString(),
        s: s.toString(),
      },
      sessionId,
    };
  },
};