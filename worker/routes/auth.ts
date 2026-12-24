import { Hono, type Context } from 'hono'
import session from '../../lib/session'
import { safeEqual, sign } from '../lib/token'
import { authenticateSession } from '../lib/withAuth'
import { deleteCookie, setCookie } from 'hono/cookie'
import type { Payload as LoginPayload, Result as LoginResult } from '../types/mysave/login'
import { type Environment } from '../types/bindings'

function getCookieOptions(ctx: Context<Environment>) {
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
    const sess = new session.init()
    const result = await sess.fetch<LoginPayload, LoginResult>(
        'POST',
        'https://api.mysave.co/express_v2/agent/login',
        {
            mobile: MYSAVE_ACCESS_PHONE,
            email: '',
            password: MYSAVE_ACCESS_PHONE.slice(-6),
            agentType: 0,
        },
    )
    if (result.code !== 200 || !result.data?.token) {
        return ctx.json({ code: 500, msg: 'Failed to login mysave.', data: false }, 500)
    }
    const agentId = result.data.loginUser?.agentId
    const token = await sign(
        {
            username,
            created_at: Date.now().toString(),
            token: result.data.token,
            ...(agentId ? { agentId } : {}),
        },
        SESSION_SECRET,
    )
    setCookie(ctx, SESSION_NAME, token, getCookieOptions(ctx))
    return ctx.json({ code: 200, msg: 'Login success.', data: true })
})

auth.post('/logout', (ctx) => {
    const { SESSION_NAME } = ctx.env
    if (!SESSION_NAME) {
        return ctx.json({ code: 500, msg: 'Server not configured.', data: false }, 500)
    }
    deleteCookie(ctx, SESSION_NAME, getCookieOptions(ctx))
    return ctx.json({ code: 200, msg: 'Logged out.', data: true })
})

export default auth