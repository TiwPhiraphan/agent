import type { Context } from 'hono'
import { deleteCookie, setCookie } from 'hono/cookie'
import session from '../../lib/session'
import { sign } from './token'
import type { Environment } from '../types/bindings'
import type { Payload as LoginPayload, Result as LoginResult } from '../types/mysave/login'

const MYSAVE_LOGIN_URL = 'https://api.mysave.co/express_v2/agent/login'
// 400 days (maximum persistent cookie lifetime allowed by modern browsers)
export const SESSION_COOKIE_MAX_AGE = 60 * 60 * 24 * 400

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

export async function setPersistentSessionCookie(
    ctx: Context<Environment>,
    username: string,
    mysaveToken: string,
    agentId?: string,
): Promise<void> {
    const { SESSION_SECRET, SESSION_NAME } = ctx.env
    const token = await sign(
        {
            username,
            created_at: Date.now().toString(),
            token: mysaveToken,
            ...(agentId ? { agentId } : {}),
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
