import { Hono, type Context } from 'hono'
import session, { type SessionFailure } from '../../lib/session'
import withAuth from '../lib/withAuth'
import { type Environment } from '../types/bindings'
import type { Result as InfoResult } from '../types/mysave/info'
import type {
    Payload as PackageListPayload,
    Result as PackageListResult,
} from '../types/mysave/package-list'
import {
    PACKAGE_CANCEL_REASONS,
    type Payload as PackageCancelPayload,
    type Result as PackageCancelResult,
} from '../types/mysave/package-cancel'
import type {
    Payload as PrintLabelPayload,
    Result as PrintLabelResult,
} from '../types/mysave/print-label'
import type { Result as RechargeCheckResult } from '../types/mysave/recharge-check'
import type {
    Payload as RechargeListPayload,
    Result as RechargeListResult,
} from '../types/mysave/recharge-list'

const MYSAVE_BASE = 'https://api.mysave.co/express_v2'

function forwardJsonResult<T extends { code: number; msg: string; data: unknown }>(
    ctx: Context<Environment>,
    result: T | SessionFailure,
    fallbackMsg: string,
) {
    if (result.code !== 200 || !result.data) {
        const status = result.code === 401 ? 401 : 500
        return ctx.json(
            {
                code: result.code || status,
                msg: result.msg || fallbackMsg,
                data: null,
            },
            status,
        )
    }
    return ctx.json(result)
}

const mysave = new Hono<Environment>()

mysave.use('*', withAuth)

mysave.get('/info', async (ctx) => {
    const sess = new session.init(ctx.get('token'))
    const result = await sess.fetch<undefined, InfoResult>(
        'GET',
        `${MYSAVE_BASE}/agent/getAgentInfo`,
        undefined,
        { signal: AbortSignal.timeout(15_000) },
    )
    return forwardJsonResult(ctx, result, 'Failed to get agent info.')
})

mysave.post('/package-list', async (ctx) => {
    const body = await ctx.req
        .json<Partial<Omit<PackageListPayload, 'agentId'>>>()
        .catch(() => null)

    if (!body) {
        return ctx.json(
            { code: 400, msg: 'ข้อมูลค้นหารายการพัสดุไม่ถูกต้อง', data: null },
            400,
        )
    }

    const validDateTime = (value: unknown): value is string => {
        if (typeof value !== 'string') return false
        const match = /^(\d{4}-\d{2}-\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(value)
        if (
            !match ||
            Number(match[2]) > 23 ||
            Number(match[3]) > 59 ||
            Number(match[4]) > 59
        ) return false
        const date = new Date(`${match[1]}T12:00:00+07:00`)
        return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === match[1]
    }

    const startTime = body.startTime
    const endTime = body.endTime
    if (
        !validDateTime(startTime) ||
        !validDateTime(endTime) ||
        startTime > endTime
    ) {
        return ctx.json(
            { code: 400, msg: 'กรุณาระบุช่วงวันที่ให้ถูกต้อง', data: null },
            400,
        )
    }

    const pageIndex = body.pageIndex
    const pageSize = body.pageSize
    const expressCode = body.expressCode ?? ''
    const pkgStatus = body.pkgStatus ?? ''
    const expressPkgNum = typeof body.expressPkgNum === 'string'
        ? body.expressPkgNum.trim().toUpperCase()
        : ''
    const textFilters = [
        body.expressPkgNum,
        body.senderPhone,
        body.senderName,
        body.receiverName,
        body.receiverPhone,
    ]
    const validStatuses = new Set(['', '0', '1', '2', '5', '7', '8', '9', '11', '12'])

    if (
        typeof pageIndex !== 'number' ||
        !Number.isInteger(pageIndex) ||
        pageIndex < 1 ||
        typeof pageSize !== 'number' ||
        !Number.isInteger(pageSize) ||
        pageSize < 1 ||
        pageSize > 100 ||
        !['', 'FLASH', 'KEX', 'THAIPOST'].includes(expressCode) ||
        !validStatuses.has(pkgStatus) ||
        expressPkgNum.length > 45 ||
        textFilters.some((value) => value !== undefined && typeof value !== 'string') ||
        (body.senderPhone?.trim().length ?? 0) > 20 ||
        (body.receiverPhone?.trim().length ?? 0) > 20 ||
        (body.senderName?.trim().length ?? 0) > 100 ||
        (body.receiverName?.trim().length ?? 0) > 100
    ) {
        return ctx.json(
            { code: 400, msg: 'ตัวกรองรายการพัสดุไม่ถูกต้อง', data: null },
            400,
        )
    }

    const sess = new session.init(ctx.get('token'))
    let agentId = ctx.get('agentId')
    if (!agentId) {
        const infoResult = await sess.fetch<undefined, InfoResult>(
            'GET',
            `${MYSAVE_BASE}/agent/getAgentInfo`,
            undefined,
            { signal: AbortSignal.timeout(15_000) },
        )
        if (infoResult.code !== 200 || !infoResult.data?.id) {
            return forwardJsonResult(ctx, infoResult, 'ไม่สามารถอ่านข้อมูลร้านค้าสำหรับค้นหาพัสดุได้')
        }
        agentId = infoResult.data.id
    }

    const payload: PackageListPayload = {
        agentId,
        startTime,
        endTime,
        expressCode,
        pageIndex,
        interFlag: 0,
        pageSize,
        pkgStatus,
        expressPkgNum,
        senderPhone: body.senderPhone?.trim() ?? '',
        senderName: body.senderName?.trim() ?? '',
        receiverName: body.receiverName?.trim() ?? '',
        contactName: '',
        receiverPhone: body.receiverPhone?.trim() ?? '',
        isSender: '',
        payStatus: 2,
    }
    const result = await sess.fetch<PackageListPayload, PackageListResult>(
        'POST',
        `${MYSAVE_BASE}/pkgInfo/queryListWithoutNoPay`,
        payload,
        { signal: AbortSignal.timeout(20_000) },
    )
    return forwardJsonResult(ctx, result, 'ไม่สามารถโหลดรายการพัสดุได้')
})

mysave.post('/package-cancel', async (ctx) => {
    const body = await ctx.req
        .json<Partial<PackageCancelPayload>>()
        .catch(() => null)

    const cancelReason = typeof body?.cancelReason === 'string'
        ? PACKAGE_CANCEL_REASONS.find((reason) => reason === body.cancelReason)
        : undefined
    const pkgId = typeof body?.pkgId === 'string' ? body.pkgId.trim() : ''

    if (!pkgId || pkgId.length > 100 || !cancelReason) {
        return ctx.json(
            { code: 400, msg: 'กรุณาระบุพัสดุและเหตุผลการเรียกคืนให้ถูกต้อง', data: null },
            400,
        )
    }

    const sess = new session.init(ctx.get('token'))
    const payload: PackageCancelPayload = { pkgId, cancelReason }
    const result = await sess.fetch<PackageCancelPayload, PackageCancelResult>(
        'POST',
        `${MYSAVE_BASE}/express/cancelExpressPkg`,
        payload,
        { signal: AbortSignal.timeout(20_000) },
    )
    return forwardJsonResult(ctx, result, 'ไม่สามารถเรียกคืนพัสดุได้')
})

mysave.post('/print-label', async (ctx) => {
    const body = await ctx.req.json<unknown>().catch(() => null)
    const isPrintLabelPayload = (value: unknown): value is string[] =>
        Array.isArray(value) &&
        value.length > 0 &&
        value.length <= 100 &&
        value.every(
            (row) =>
                typeof row === 'string' &&
                row.trim().length > 0 &&
                row.trim().length <= 100,
        )

    if (!isPrintLabelPayload(body)) {
        return ctx.json(
            { code: 400, msg: 'กรุณาเลือกรายการพัสดุสำหรับพิมพ์', data: null },
            400,
        )
    }

    const sess = new session.init(ctx.get('token'))
    const payload: PrintLabelPayload = body.map((row) => row.trim())
    const result = await sess.fetch<PrintLabelPayload, PrintLabelResult>(
        'POST',
        `${MYSAVE_BASE}/express/printPkgWayBill/V2`,
        payload,
        { signal: AbortSignal.timeout(30_000) },
    )
    return forwardJsonResult(ctx, result, 'ไม่สามารถพิมพ์ใบปะหน้าได้')
})

mysave.post('/recharge-list', async (ctx) => {
    const body = await ctx.req
        .json<Partial<RechargeListPayload>>()
        .catch(() => ({}) as Partial<RechargeListPayload>)

    const pageIndex =
        typeof body.pageIndex === 'number' && Number.isInteger(body.pageIndex) && body.pageIndex >= 1
            ? body.pageIndex
            : 1
    const pageSize =
        typeof body.pageSize === 'number' &&
        Number.isInteger(body.pageSize) &&
        body.pageSize >= 1 &&
        body.pageSize <= 50
            ? body.pageSize
            : 5

    const sess = new session.init(ctx.get('token'))
    const result = await sess.fetch<RechargeListPayload, RechargeListResult>(
        'POST',
        `${MYSAVE_BASE}/agentBillRecharge/rechargeList`,
        { pageIndex, pageSize },
    )
    return forwardJsonResult(ctx, result, 'Failed to get recharge list.')
})

mysave.get('/recharge-qr', async (ctx) => {
    const rawAmount = ctx.req.query('amount')
    const amount = Number(rawAmount)
    if (!rawAmount || !Number.isFinite(amount) || amount < 5) {
        return ctx.json(
            {
                code: 400,
                msg: 'จำนวนเงินขั้นต่ำ 5 บาท',
                data: null,
            },
            400,
        )
    }

    const params = new URLSearchParams({
        amount: String(amount),
        remark: '',
        couponId: '',
    })

    try {
        const response = await fetch(
            `${MYSAVE_BASE}/agentBillRecharge/recharge?${params.toString()}`,
            {
                method: 'GET',
                headers: {
                    Authorization: ctx.get('token'),
                },
            },
        )

        const contentType = response.headers.get('content-type') ?? ''
        if (!response.ok || contentType.includes('application/json') || contentType.includes('text/')) {
            const text = await response.text().catch(() => '')
            let parsedCode = response.status
            let parsedMsg = 'ไม่สามารถสร้าง QR Code เติมเงินได้'
            if (text) {
                try {
                    const json = JSON.parse(text) as { code?: unknown; msg?: unknown; message?: unknown }
                    if (typeof json.code === 'number') parsedCode = json.code
                    if (typeof json.msg === 'string' && json.msg) parsedMsg = json.msg
                    else if (typeof json.message === 'string' && json.message) parsedMsg = json.message
                } catch {
                    parsedMsg = text
                }
            }
            const status = parsedCode === 401 ? 401 : response.status >= 400 && response.status < 500 ? 400 : 500
            return ctx.json(
                {
                    code: parsedCode || status,
                    msg: parsedMsg,
                    data: null,
                },
                status,
            )
        }

        const buffer = await response.arrayBuffer()
        if (buffer.byteLength === 0) {
            return ctx.json(
                {
                    code: 500,
                    msg: 'ไม่ได้รับข้อมูลรูปภาพ QR Code',
                    data: null,
                },
                500,
            )
        }

        return new Response(buffer, {
            status: 200,
            headers: {
                'Content-Type': contentType || 'image/png',
                'Cache-Control': 'no-store',
            },
        })
    } catch (error) {
        return ctx.json(
            {
                code: 500,
                msg: error instanceof Error ? error.message : 'Failed to generate QR code.',
                data: null,
            },
            500,
        )
    }
})

mysave.get('/recharge-check', async (ctx) => {
    const sess = new session.init(ctx.get('token'))
    const result = await sess.fetch<undefined, RechargeCheckResult>(
        'GET',
        `${MYSAVE_BASE}/agentBillRecharge/gbpay/queryPaymentResult`,
    )
    return forwardJsonResult(ctx, result, 'Failed to check payment result.')
})

export default mysave
