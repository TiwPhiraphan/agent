const encoder = new TextEncoder()
const PBKDF2_ITERATIONS = 100_000
const SALT_BYTES = 16
const HASH_BITS = 256

function toBase64Url(bytes: Uint8Array): string {
    return btoa(String.fromCharCode(...bytes))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '')
}

function fromBase64Url(text: string): Uint8Array {
    const padded = text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4)
    const binary = atob(padded)
    return Uint8Array.from(binary, (c) => c.charCodeAt(0))
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
    if (a.length !== b.length) return false
    let diff = 0
    for (let i = 0; i < a.length; i++) {
        diff |= a[i] ^ b[i]
    }
    return diff === 0
}

async function derivePbkdf2(
    password: string,
    salt: Uint8Array,
    iterations: number,
    lengthBits: number,
): Promise<Uint8Array> {
    const keyMaterial = await crypto.subtle.importKey(
        'raw',
        encoder.encode(password),
        'PBKDF2',
        false,
        ['deriveBits'],
    )
    const bits = await crypto.subtle.deriveBits(
        {
            name: 'PBKDF2',
            hash: 'SHA-256',
            salt: salt as BufferSource,
            iterations,
        },
        keyMaterial,
        lengthBits,
    )
    return new Uint8Array(bits)
}

/**
 * Hashes a plaintext password using PBKDF2-SHA256 with a random 16-byte salt.
 * Format: pbkdf2$sha256$<iterations>$<salt_b64url>$<hash_b64url>
 */
export async function hashPassword(password: string): Promise<string> {
    const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES))
    const derived = await derivePbkdf2(password, salt, PBKDF2_ITERATIONS, HASH_BITS)
    return `pbkdf2$sha256$${PBKDF2_ITERATIONS}$${toBase64Url(salt)}$${toBase64Url(derived)}`
}

/**
 * Verifies a plaintext password against a stored PBKDF2-SHA256 hash in constant time.
 */
export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
    const parts = storedHash.split('$')
    if (parts.length !== 5) return false
    const [scheme, digest, iterStr, saltB64, hashB64] = parts
    if (scheme !== 'pbkdf2' || digest !== 'sha256') return false

    const iterations = Number(iterStr)
    if (!Number.isInteger(iterations) || iterations < 1 || iterations > PBKDF2_ITERATIONS) {
        return false
    }

    try {
        const salt = fromBase64Url(saltB64)
        const expected = fromBase64Url(hashB64)
        if (salt.length === 0 || expected.length === 0) return false
        const derived = await derivePbkdf2(password, salt, iterations, expected.length * 8)
        return constantTimeEqual(derived, expected)
    } catch {
        return false
    }
}
