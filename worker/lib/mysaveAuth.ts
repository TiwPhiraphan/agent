import type { Context } from 'hono'
import { deleteCookie, setCookie } from 'hono/cookie'
import session from '../../lib/session'
import { sign } from './token'
import type { D1Database, Environment } from '../types/bindings'
import type { Payload as LoginPayload, Result as LoginResult } from '../types/mysave/login'
import type { Result as InfoResult } from '../types/mysave/info'

const MYSAVE_LOGIN_URL = 'https://api.mysave.co/express_v2/agent/login'
const MYSAVE_INFO_URL = 'https://api.mysave.co/express_v2/agent/getAgentInfo'
// 400 days (maximum persistent cookie lifetime allowed by modern browsers)
export const SESSION_COOKIE_MAX_AGE = 60 * 60 * 24 * 400

type MysaveTokenRow = {
    phone: string
    token: string
    agent_id: string | null
    updated_at: number
}

const inFlightRefreshes = new Map<string, Promise<{ token: string; agentId: string; updatedAt: number } | null>>()

export function getBaseCookieOptions(ctx: Context<Environment>) {
    const isHttps =
        ctx.req.header('x-forwarded-proto')?.split(',')[0]?.trim() === 'https' ||
        new URL(ctx.req.url).protocol === 'https:'
    return {
        httpOnly: true,
        secure: isHttps,
        sameSite: 'Lax',
        path: '/',
    } as const
}

export async function loginToMysave(
    phone: string,
): Promise<{ ok: true; token: string; agentId?: string } | { ok: false }> {
    const sess = new session.init()
    const result = await sess.fetch<LoginPayload, LoginResult>(
        'POST',
        MYSAVE_LOGIN_URL,
        {
            mobile: phone,
            email: '',
            password: phone.slice(-6),
            agentType: 0,
        },
        { signal: AbortSignal.timeout(15_000) },
    )
    if (result.code !== 200 || !result.data?.token) {
        return { ok: false }
    }
    return {
        ok: true,
        token: result.data.token,
        agentId: result.data.loginUser?.agentId,
    }
}

export async function getMysaveTokenFromDb(
    db: D1Database,
    phone: string,
): Promise<{ token: string; agentId: string; updatedAt: number } | null> {
    const row = await db
        .prepare('SELECT token, agent_id, updated_at FROM mysave_tokens WHERE phone = ? LIMIT 1')
        .bind(phone)
        .first<Pick<MysaveTokenRow, 'token' | 'agent_id' | 'updated_at'>>()
    if (!row?.token) return null
    return {
        token: row.token,
        agentId: row.agent_id ?? '',
        updatedAt: row.updated_at,
    }
}

export async function saveMysaveTokenToDb(
    db: D1Database,
    phone: string,
    token: string,
    agentId?: string | null,
): Promise<number> {
    const now = Date.now()
    await db
        .prepare(
            `INSERT INTO mysave_tokens (phone, token, agent_id, updated_at)
             VALUES (?, ?, ?, ?)
             ON CONFLICT(phone) DO UPDATE SET
               token = excluded.token,
               agent_id = COALESCE(excluded.agent_id, mysave_tokens.agent_id),
               updated_at = excluded.updated_at`,
        )
        .bind(phone, token, agentId ?? null, now)
        .run()
    return now
}

export async function refreshMysaveToken(
    ctx: Context<Environment>,
): Promise<{ token: string; agentId: string; updatedAt: number } | null> {
    const { MYSAVE_ACCESS_PHONE, DB } = ctx.env
    if (!MYSAVE_ACCESS_PHONE || !DB) return null

    let pending = inFlightRefreshes.get(MYSAVE_ACCESS_PHONE)
    if (!pending) {
        pending = (async () => {
            const loginResult = await loginToMysave(MYSAVE_ACCESS_PHONE)
            if (!loginResult.ok) return null
            const updatedAt = await saveMysaveTokenToDb(
                DB,
                MYSAVE_ACCESS_PHONE,
                loginResult.token,
                loginResult.agentId,
            )
            return {
                token: loginResult.token,
                agentId: loginResult.agentId ?? '',
                updatedAt,
            }
        })().finally(() => {
            inFlightRefreshes.delete(MYSAVE_ACCESS_PHONE)
        })
        inFlightRefreshes.set(MYSAVE_ACCESS_PHONE, pending)
    }

    const refreshed = await pending
    if (!refreshed) return null

    ctx.set('token', refreshed.token)
    if (refreshed.agentId) {
        ctx.set('agentId', refreshed.agentId)
    }
    return refreshed
}

export async function ensureMysaveToken(
    ctx: Context<Environment>,
): Promise<{ token: string; agentId: string; updatedAt: number } | null> {
    const { MYSAVE_ACCESS_PHONE, DB } = ctx.env
    if (!MYSAVE_ACCESS_PHONE || !DB) return null

    const existing = await getMysaveTokenFromDb(DB, MYSAVE_ACCESS_PHONE)
    if (existing) {
        ctx.set('token', existing.token)
        ctx.set('agentId', existing.agentId)
        return existing
    }
    return refreshMysaveToken(ctx)
}

export type MysaveTokenCheckResult =
    | { ok: true; refreshed: boolean }
    | { ok: false; code: 500 | 502; msg: string }

export async function verifyAndRefreshMysaveToken(
    ctx: Context<Environment>,
): Promise<MysaveTokenCheckResult> {
    const { MYSAVE_ACCESS_PHONE, DB } = ctx.env
    if (!MYSAVE_ACCESS_PHONE || !DB) {
        return { ok: false, code: 500, msg: 'Server not configured.' }
    }

    const existing = await getMysaveTokenFromDb(DB, MYSAVE_ACCESS_PHONE)
    if (!existing) {
        const refreshed = await refreshMysaveToken(ctx)
        if (!refreshed) {
            return { ok: false, code: 500, msg: 'Failed to login mysave.' }
        }
        return { ok: true, refreshed: true }
    }

    const sess = new session.init(existing.token)
    const probe = await sess.fetch<undefined, InfoResult>(
        'GET',
        MYSAVE_INFO_URL,
        undefined,
        { signal: AbortSignal.timeout(15_000) },
    )

    if (probe.code === 200 && probe.data) {
        return { ok: true, refreshed: false }
    }

    if (probe.code === 401) {
        const refreshed = await refreshMysaveToken(ctx)
        if (!refreshed) {
            return { ok: false, code: 500, msg: 'Failed to refresh mysave token.' }
        }
        return { ok: true, refreshed: true }
    }

    return {
        ok: false,
        code: 502,
        msg: probe.msg || 'Failed to verify mysave token.',
    }
}

export async function setPersistentSessionCookie(
    ctx: Context<Environment>,
    userId: number,
    username: string,
): Promise<void> {
    const { SESSION_SECRET, SESSION_NAME } = ctx.env
    const token = await sign(
        {
            userId,
            username,
            created_at: Date.now().toString(),
        },
        SESSION_SECRET,
    )
    setCookie(ctx, SESSION_NAME, token, {
        ...getBaseCookieOptions(ctx),
        maxAge: SESSION_COOKIE_MAX_AGE,
    })
}

export function clearSessionCookie(ctx: Context<Environment>): void {
    const { SESSION_NAME } = ctx.env
    if (!SESSION_NAME) return
    deleteCookie(ctx, SESSION_NAME, getBaseCookieOptions(ctx))
}
