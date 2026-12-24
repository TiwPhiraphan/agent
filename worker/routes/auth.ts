import { Hono } from 'hono'
import {
    clearSessionCookie,
    loginToMysave,
    setPersistentSessionCookie,
} from '../lib/mysaveAuth'
import { safeEqual } from '../lib/token'
import { authenticateSession } from '../lib/withAuth'
import { type Environment } from '../types/bindings'

const auth = new Hono<Environment>()

auth.post('/check-session', async (ctx) => {
    const result = await authenticateSession(ctx)
    if (result.ok === false) return result.response
    return ctx.json({ code: 200, msg: 'Valid session.', data: true })
})

auth.post('/login', async (ctx) => {
    const body = await ctx.req.json<{ username?: unknown; password?: unknown }>().catch(() => null)
    const username = body?.username
    const password = body?.password
    if (typeof username !== 'string' || typeof password !== 'string') {
        return ctx.json({ code: 400, msg: 'Invalid request.', data: false }, 400)
    }
    const {
        ADMIN_USERNAME,
        ADMIN_PASSWORD,
        SESSION_SECRET,
        SESSION_NAME,
        MYSAVE_ACCESS_PHONE,
    } = ctx.env
    if (
        !ADMIN_USERNAME ||
        !ADMIN_PASSWORD ||
        !SESSION_SECRET ||
        !SESSION_NAME ||
        !MYSAVE_ACCESS_PHONE
    ) {
        return ctx.json({ code: 500, msg: 'Server not configured.', data: false }, 500)
    }
    const userOk = await safeEqual(username, ADMIN_USERNAME)
    const passOk = await safeEqual(password, ADMIN_PASSWORD)
    if (!userOk || !passOk) {
        return ctx.json({ code: 401, msg: 'Wrong username or password.', data: false }, 401)
    }
    const loginResult = await loginToMysave(MYSAVE_ACCESS_PHONE)
    if (!loginResult.ok) {
        return ctx.json({ code: 500, msg: 'Failed to login mysave.', data: false }, 500)
    }
    await setPersistentSessionCookie(ctx, username, loginResult.token, loginResult.agentId)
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