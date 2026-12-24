import type { Context } from 'hono'
import { defineMiddleware } from 'hono/handler'
import { getCookie } from 'hono/cookie'
import { safeEqual, verify, type TokenPayload } from './token'
import { type Environment } from '../types/bindings'

type AuthCheckResult =
    | { ok: true; session: TokenPayload }
    | { ok: false; response: Response }

export async function authenticateSession(ctx: Context<Environment>): Promise<AuthCheckResult> {
    const { SESSION_NAME, SESSION_SECRET, ADMIN_USERNAME } = ctx.env
    if (!SESSION_NAME || !SESSION_SECRET || !ADMIN_USERNAME) {
        return { ok: false, response: ctx.json({ code: 500, msg: 'Server not configured.', data: false }, 500) }
    }
    const token = getCookie(ctx, SESSION_NAME)
    if (!token) {
        return { ok: false, response: ctx.json({ code: 401, msg: 'Token not found.', data: false }, 401) }
    }
    const session = await verify(token, SESSION_SECRET)
    if (!session || !session.token || typeof session.username !== 'string') {
        return { ok: false, response: ctx.json({ code: 401, msg: 'Invalid token.', data: false }, 401) }
    }
    if (!(await safeEqual(session.username, ADMIN_USERNAME))) {
        return { ok: false, response: ctx.json({ code: 403, msg: 'Forbidden.', data: false }, 403) }
    }
    return { ok: true, session }
}

export default defineMiddleware<Environment>(async (ctx, next) => {
    const auth = await authenticateSession(ctx)
    if (auth.ok === false) return auth.response
    ctx.set('token', auth.session.token)
    ctx.set('agentId', auth.session.agentId ?? '')
    await next()
})