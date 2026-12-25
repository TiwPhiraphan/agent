import type { Context } from 'hono'
import { defineMiddleware } from 'hono/handler'
import { getCookie } from 'hono/cookie'
import { ensureMysaveToken } from './mysaveAuth'
import { safeEqual, verify, type TokenPayload } from './token'
import { type Environment } from '../types/bindings'

type UserRow = {
    id: number
    username: string
    is_active: number
}

type AuthCheckResult =
    | { ok: true; session: TokenPayload }
    | { ok: false; response: Response }

export async function authenticateSession(ctx: Context<Environment>): Promise<AuthCheckResult> {
    const { SESSION_NAME, SESSION_SECRET, DB } = ctx.env
    if (!SESSION_NAME || !SESSION_SECRET || !DB) {
        return { ok: false, response: ctx.json({ code: 500, msg: 'Server not configured.', data: false }, 500) }
    }
    const token = getCookie(ctx, SESSION_NAME)
    if (!token) {
        return { ok: false, response: ctx.json({ code: 401, msg: 'Token not found.', data: false }, 401) }
    }
    const session = await verify(token, SESSION_SECRET)
    if (
        !session ||
        typeof session.userId !== 'number' ||
        !Number.isInteger(session.userId) ||
        typeof session.username !== 'string' ||
        !session.username
    ) {
        return { ok: false, response: ctx.json({ code: 401, msg: 'Invalid token.', data: false }, 401) }
    }

    const user = await DB.prepare('SELECT id, username, is_active FROM users WHERE id = ? LIMIT 1')
        .bind(session.userId)
        .first<UserRow>()

    if (!user || !(await safeEqual(session.username, user.username))) {
        return { ok: false, response: ctx.json({ code: 401, msg: 'Invalid token.', data: false }, 401) }
    }
    if (user.is_active !== 1) {
        return { ok: false, response: ctx.json({ code: 403, msg: 'Forbidden.', data: false }, 403) }
    }

    return { ok: true, session }
}

export default defineMiddleware<Environment>(async (ctx, next) => {
    const auth = await authenticateSession(ctx)
    if (auth.ok === false) return auth.response

    ctx.set('userId', auth.session.userId)
    ctx.set('username', auth.session.username)

    const mysave = await ensureMysaveToken(ctx)
    if (!mysave) {
        return ctx.json({ code: 500, msg: 'Failed to login mysave.', data: false }, 500)
    }

    await next()
})
