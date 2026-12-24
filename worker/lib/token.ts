const encoder = new TextEncoder()
const decoder = new TextDecoder()

function toBase64Url(bytes: Uint8Array): string {
    return btoa(String.fromCharCode(...bytes))
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");
}

function fromBase64Url(text: string) {
    const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"))
    return Uint8Array.from(binary, (c) => c.charCodeAt(0))
}

function importKey(secret: string) {
    if (!secret) throw new Error("SESSION_SECRET is missing")
    return crypto.subtle.importKey(
        "raw",
        encoder.encode(secret),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["sign", "verify"],
    )
}

export type TokenPayload = {
    token: string
    username: string
    created_at: string
    agentId?: string
}

export async function safeEqual(a: string, b: string): Promise<boolean> {
    const hash = async (s: string) =>
        new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(s)))
    const [x, y] = await Promise.all([hash(a), hash(b)])
    return x.reduce((diff, byte, i) => diff | (byte ^ y[i]), 0) === 0
}

export async function sign(payload: TokenPayload, secret: string): Promise<string> {
    const key = await importKey(secret)
    const data = toBase64Url(encoder.encode(JSON.stringify(payload)))
    const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(data))
    return `${data}.${toBase64Url(new Uint8Array(signature))}`
}

export async function verify(token: string, secret: string): Promise<TokenPayload | null> {
    const key = await importKey(secret)
    const [data, signature, extra] = token.split(".")
    if (!data || !signature || extra !== undefined) return null
    try {
        const valid = await crypto.subtle.verify(
            "HMAC",
            key,
            fromBase64Url(signature),
            encoder.encode(data),
        )
        if (!valid) return null
        return JSON.parse(decoder.decode(fromBase64Url(data))) as TokenPayload
    } catch {
        return null
    }
}