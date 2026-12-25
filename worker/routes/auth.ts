import { Hono } from 'hono'
import {
    clearSessionCookie,
    ensureMysaveToken,
    setPersistentSessionCookie,
    verifyAndRefreshMysaveToken,
} from '../lib/mysaveAuth'
import { verifyPassword } from '../lib/password'
import { authenticateSession } from '../lib/withAuth'
import { type Environment } from '../types/bindings'

type UserAuthRow = {
    id: number
    username: string
    password_hash: string
    is_active: number
}

const auth = new Hono<Environment>()

auth.post('/check-session', async (ctx) => {
    const result = await authenticateSession(ctx)
    if (result.ok === false) return result.response
    return ctx.json({ code: 200, msg: 'Valid session.', data: true })
})

auth.post('/check-token', async (ctx) => {
    const sessionResult = await authenticateSession(ctx)
    if (sessionResult.ok === false) return sessionResult.response

    const tokenResult = await verifyAndRefreshMysaveToken(ctx)
    if (!tokenResult.ok) {
        return ctx.json(
            { code: tokenResult.code, msg: tokenResult.msg, data: null },
            tokenResult.code,
        )
    }

    return ctx.json({
        code: 200,
        msg: tokenResult.refreshed
            ? 'Mysave token was overwritten and refreshed.'
            : 'Mysave token is valid.',
        data: {
            valid: true,
            refreshed: tokenResult.refreshed,
        },
    })
})

auth.get('/mysave-token', async (ctx) => {
    const sessionResult = await authenticateSession(ctx)
    if (sessionResult.ok === false) return sessionResult.response

    const mysave = await ensureMysaveToken(ctx)
    if (!mysave) {
        return ctx.json({ code: 500, msg: 'Failed to load mysave token.', data: null }, 500)
    }

    return ctx.json({
        code: 200,
        msg: 'Loaded mysave token.',
        data: {
            token: mysave.token,
            agentId: mysave.agentId,
            updatedAt: mysave.updatedAt,
        },
    })
})

auth.post('/login', async (ctx) => {
    const body = await ctx.req.json<{ username?: unknown; password?: unknown }>().catch(() => null)
    const username = typeof body?.username === 'string' ? body.username.trim() : ''
    const password = body?.password
    if (!username || typeof password !== 'string' || !password) {
        return ctx.json({ code: 400, msg: 'Invalid request.', data: false }, 400)
    }

    const { SESSION_SECRET, SESSION_NAME, MYSAVE_ACCESS_PHONE, DB } = ctx.env
    if (!SESSION_SECRET || !SESSION_NAME || !MYSAVE_ACCESS_PHONE || !DB) {
        return ctx.json({ code: 500, msg: 'Server not configured.', data: false }, 500)
    }

    const user = await DB.prepare(
        'SELECT id, username, password_hash, is_active FROM users WHERE username = ? LIMIT 1',
    )
        .bind(username)
        .first<UserAuthRow>()

    if (!user || !(await verifyPassword(password, user.password_hash))) {
        return ctx.json({ code: 401, msg: 'Wrong username or password.', data: false }, 401)
    }
    if (user.is_active !== 1) {
        return ctx.json({ code: 403, msg: 'Account is disabled.', data: false }, 403)
    }

    const mysave = await ensureMysaveToken(ctx)
    if (!mysave) {
        return ctx.json({ code: 500, msg: 'Failed to login mysave.', data: false }, 500)
    }

    await setPersistentSessionCookie(ctx, user.id, user.username)
    return ctx.json({ code: 200, msg: 'Login success.', data: true })
})

auth.post('/logout', (ctx) => {
    const { SESSION_NAME } = ctx.env
    if (!SESSION_NAME) {
        return ctx.json({ code: 500, msg: 'Server not configured.', data: false }, 500)
    }
    clearSessionCookie(ctx)
    return ctx.json({ code: 200, msg: 'Logged out.', data: true })
})

export default auth
