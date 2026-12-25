import { Hono, type Context } from 'hono'
import session, { type HttpMethod, type ServerTarget, type SessionFailure } from '../../lib/session'
import { refreshMysaveToken } from '../lib/mysaveAuth'
import withAuth from '../lib/withAuth'
import { type Environment } from '../types/bindings'
import type { Result as InfoResult } from '../types/mysave/info'
import type { Result as CashcounterAnalysisResult } from '../types/mysave/cashcounter-analysis'
import type {
    Payload as PackageListPayload,
    Result as PackageListResult,
} from '../types/mysave/package-list'
import type {
    PackageCountsData,
    Payload as PackageCountsPayload,
    Result as PackageCountsResult,
} from '../types/mysave/package-counts'
import {
    PACKAGE_CANCEL_REASONS,
    type Payload as PackageCancelPayload,
    type Result as PackageCancelResult,
} from '../types/mysave/package-cancel'
import type {
    Payload as PrintLabelPayload,
    Result as PrintLabelResult,
} from '../types/mysave/print-label'
import type {
    Payload as PrintReceiptPayload,
    Result as PrintReceiptResult,
} from '../types/mysave/print-receipt'
import type {
    Payload as PickupAnalysisPayload,
    Result as PickupAnalysisResult,
} from '../types/mysave/pickup-analysis'
import type {
    Payload as PickupListPayload,
    Result as PickupListResult,
} from '../types/mysave/pickup-list'
import type {
    Payload as PickupNoticePayload,
    Result as PickupNoticeResult,
} from '../types/mysave/pickup-notice'
import type { Result as RechargeCheckResult } from '../types/mysave/recharge-check'
import type {
    Payload as RechargeListPayload,
    Result as RechargeListResult,
} from '../types/mysave/recharge-list'
import type {
    PickUpOrdersPayload,
    PickUpOrdersResult,
    PrintDropOffOrderPayload,
    PrintDropOffOrderResult,
    QueryDropOffListPayload,
    QueryDropOffListResult,
    QueryPrePickPkgListPayload,
    QueryPrePickPkgListResult,
    QueryUnPickPkgListPayload,
    QueryUnPickPkgListResult,
} from '../types/mysave/drop-off'

const MYSAVE_BASE = 'https://api.mysave.co/express_v2'
const VALID_EXPRESS_CODES = new Set(['', 'FLASH', 'KEX', 'THAIPOST'])
const PACKAGE_COUNT_EXPRESS_GROUPS: Array<{
    target: keyof PackageCountsData
    codes: string[]
}> = [
    { target: 'FLASH', codes: ['FLASH', 'FLASHFRUIT', 'FLASHBULKY'] },
    { target: 'THAIPOST', codes: ['THAIPOST'] },
    { target: 'KERRY', codes: ['KERRY'] },
    { target: 'MYSAVEFRUIT', codes: ['MYSAVEFRUIT'] },
]

const mysaveTokenQueues = new Map<string, Promise<void>>()

async function enqueueMysaveRequest<T>(
    token: string | undefined,
    task: () => Promise<T>,
): Promise<T> {
    if (!token) return task()

    const previous = mysaveTokenQueues.get(token) ?? Promise.resolve()
    let release!: () => void
    const current = new Promise<void>((resolve) => {
        release = resolve
    })
    mysaveTokenQueues.set(token, current)

    await previous.catch(() => undefined)
    try {
        return await task()
    } finally {
        release()
        if (mysaveTokenQueues.get(token) === current) {
            mysaveTokenQueues.delete(token)
        }
    }
}

function isValidDateTime(value: unknown): value is string {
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

async function fetchMysave<Req = unknown, Res extends { code: number; msg: string; data: unknown } = { code: number; msg: string; data: unknown }>(
    ctx: Context<Environment>,
    method: HttpMethod,
    url: ServerTarget,
    payload?: Req,
    options: Pick<RequestInit, 'signal'> = {},
): Promise<Res | SessionFailure> {
    const token = ctx.get('token')
    return enqueueMysaveRequest(token, async () => {
        const sess = new session.init(token)
        const result = await sess.fetch<Req, Res>(method, url, payload, options)
        if (result.code === 401) {
            const refreshed = await refreshMysaveToken(ctx)
            if (refreshed) {
                const retrySess = new session.init(refreshed.token)
                return retrySess.fetch<Req, Res>(method, url, payload, options)
            }
        }
        return result
    })
}

async function resolveAgentId(
    ctx: Context<Environment>,
): Promise<{ ok: true; agentId: string } | { ok: false; response: Response }> {
    const existing = ctx.get('agentId')
    if (existing) return { ok: true, agentId: existing }

    const infoResult = await fetchMysave<undefined, InfoResult>(
        ctx,
        'GET',
        `${MYSAVE_BASE}/agent/getAgentInfo`,
        undefined,
        { signal: AbortSignal.timeout(15_000) },
    )
    if (infoResult.code !== 200 || !infoResult.data?.id) {
        return {
            ok: false,
            response: forwardJsonResult(ctx, infoResult, 'ไม่สามารถอ่านข้อมูลร้านค้าได้'),
        }
    }
    return { ok: true, agentId: infoResult.data.id }
}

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
    const result = await fetchMysave<undefined, InfoResult>(
        ctx,
        'GET',
        `${MYSAVE_BASE}/agent/getAgentInfo`,
        undefined,
        { signal: AbortSignal.timeout(15_000) },
    )
    return forwardJsonResult(ctx, result, 'Failed to get agent info.')
})

mysave.get('/cashcounter-analysis', async (ctx) => {
    const result = await fetchMysave<undefined, CashcounterAnalysisResult>(
        ctx,
        'GET',
        `${MYSAVE_BASE}/cashcounter/queryAnalysis`,
        undefined,
        { signal: AbortSignal.timeout(15_000) },
    )
    return forwardJsonResult(ctx, result, 'ไม่สามารถโหลดข้อมูลวิเคราะห์จาก Mysave ได้')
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

    const startTime = body.startTime
    const endTime = body.endTime
    if (
        !isValidDateTime(startTime) ||
        !isValidDateTime(endTime) ||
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
        !VALID_EXPRESS_CODES.has(expressCode) ||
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

    const agentResult = await resolveAgentId(ctx)
    if (!agentResult.ok) return agentResult.response
    const agentId = agentResult.agentId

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
    const result = await fetchMysave<PackageListPayload, PackageListResult>(
        ctx,
        'POST',
        `${MYSAVE_BASE}/pkgInfo/queryListWithoutNoPay`,
        payload,
        { signal: AbortSignal.timeout(20_000) },
    )
    return forwardJsonResult(ctx, result, 'ไม่สามารถโหลดรายการพัสดุได้')
})

mysave.post('/package-counts', async (ctx) => {
    const body = await ctx.req
        .json<Partial<PackageCountsPayload>>()
        .catch(() => null)

    if (!body) {
        return ctx.json(
            { code: 400, msg: 'ข้อมูลค้นหาจำนวนพัสดุไม่ถูกต้อง', data: null },
            400,
        )
    }

    const startTime = body.startTime
    const endTime = body.endTime
    const pkgStatus = body.pkgStatus ?? '12'
    const validStatuses = new Set(['', '0', '1', '2', '5', '7', '8', '9', '11', '12'])

    if (
        !isValidDateTime(startTime) ||
        !isValidDateTime(endTime) ||
        startTime > endTime ||
        !validStatuses.has(pkgStatus)
    ) {
        return ctx.json(
            { code: 400, msg: 'กรุณาระบุช่วงวันที่หรือสถานะพัสดุให้ถูกต้อง', data: null },
            400,
        )
    }

    const agentResult = await resolveAgentId(ctx)
    if (!agentResult.ok) return agentResult.response
    const agentId = agentResult.agentId

    const counts: PackageCountsData = {
        FLASH: 0,
        THAIPOST: 0,
        KERRY: 0,
        MYSAVEFRUIT: 0,
    }

    for (const group of PACKAGE_COUNT_EXPRESS_GROUPS) {
        for (const expressCode of group.codes) {
            if (ctx.req.raw.signal?.aborted) {
                return ctx.json(
                    { code: 408, msg: 'ยกเลิกการโหลดจำนวนพัสดุแล้ว', data: null },
                    408,
                )
            }

            const payload: PackageListPayload = {
                agentId,
                startTime,
                endTime,
                expressCode,
                pageIndex: 1,
                interFlag: 0,
                pageSize: 1,
                pkgStatus,
                expressPkgNum: '',
                senderPhone: '',
                senderName: '',
                receiverName: '',
                contactName: '',
                receiverPhone: '',
                isSender: '',
                payStatus: 2,
            }

            const result = await fetchMysave<PackageListPayload, PackageListResult>(
                ctx,
                'POST',
                `${MYSAVE_BASE}/pkgInfo/queryListWithoutNoPay`,
                payload,
                { signal: AbortSignal.timeout(20_000) },
            )

            if (result.code !== 200 || !result.data) {
                return forwardJsonResult(ctx, result, 'ไม่สามารถโหลดจำนวนพัสดุได้')
            }

            counts[group.target] += result.data.total ?? 0
        }
    }

    const response: PackageCountsResult = {
        code: 200,
        msg: 'success',
        data: counts,
    }
    return ctx.json(response)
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

    const payload: PackageCancelPayload = { pkgId, cancelReason }
    const result = await fetchMysave<PackageCancelPayload, PackageCancelResult>(
        ctx,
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

    const payload: PrintLabelPayload = body.map((row) => row.trim())
    const result = await fetchMysave<PrintLabelPayload, PrintLabelResult>(
        ctx,
        'POST',
        `${MYSAVE_BASE}/express/printPkgWayBill/V2`,
        payload,
        { signal: AbortSignal.timeout(30_000) },
    )
    return forwardJsonResult(ctx, result, 'ไม่สามารถพิมพ์ใบปะหน้าได้')
})

mysave.post('/print-receipt', async (ctx) => {
    const body = await ctx.req
        .json<Partial<PrintReceiptPayload>>()
        .catch(() => null)

    const cashCounterId = typeof body?.cashCounterId === 'string'
        ? body.cashCounterId.trim()
        : ''

    if (!cashCounterId || cashCounterId.length > 100) {
        return ctx.json(
            { code: 400, msg: 'ไม่พบเลขชุดพัสดุสำหรับพิมพ์ใบเสร็จ', data: null },
            400,
        )
    }

    const payload: PrintReceiptPayload = { cashCounterId }
    const result = await fetchMysave<PrintReceiptPayload, PrintReceiptResult>(
        ctx,
        'POST',
        `${MYSAVE_BASE}/cashcounter/printReceipt`,
        payload,
        { signal: AbortSignal.timeout(30_000) },
    )
    return forwardJsonResult(ctx, result, 'ไม่สามารถพิมพ์ใบเสร็จได้')
})

mysave.post('/pickup-analysis', async (ctx) => {
    const body = await ctx.req
        .json<Partial<Omit<PickupAnalysisPayload, 'agentId'>>>()
        .catch(() => null)

    if (!body || !isValidDateTime(body.date)) {
        return ctx.json(
            { code: 400, msg: 'กรุณาระบุวันที่สำหรับสรุปยอดเข้ารับให้ถูกต้อง', data: null },
            400,
        )
    }

    const pageIndex =
        typeof body.pageIndex === 'number' && Number.isInteger(body.pageIndex) && body.pageIndex >= 1
            ? body.pageIndex
            : 1
    const pageSize =
        typeof body.pageSize === 'number' && Number.isInteger(body.pageSize) && body.pageSize >= 1 && body.pageSize <= 50
            ? body.pageSize
            : 20

    const agentResult = await resolveAgentId(ctx)
    if (!agentResult.ok) return agentResult.response

    const payload: PickupAnalysisPayload = {
        agentId: agentResult.agentId,
        date: body.date,
        pageIndex,
        pageSize,
    }
    const result = await fetchMysave<PickupAnalysisPayload, PickupAnalysisResult>(
        ctx,
        'POST',
        `${MYSAVE_BASE}/pkgInfo/queryDayAnalysisList`,
        payload,
        { signal: AbortSignal.timeout(20_000) },
    )
    return forwardJsonResult(ctx, result, 'ไม่สามารถโหลดสรุปยอดเข้ารับประจำวันได้')
})

mysave.post('/pickup-list', async (ctx) => {
    const body = await ctx.req
        .json<Partial<PickupListPayload>>()
        .catch(() => null)

    if (!body) {
        return ctx.json(
            { code: 400, msg: 'ข้อมูลค้นหาประวัติการเรียกรับไม่ถูกต้อง', data: null },
            400,
        )
    }

    const startTime = typeof body.startTime === 'string' ? body.startTime.trim() : ''
    const endTime = typeof body.endTime === 'string' ? body.endTime.trim() : ''
    if (
        (startTime !== '' && !isValidDateTime(startTime)) ||
        (endTime !== '' && !isValidDateTime(endTime)) ||
        (startTime !== '' && endTime !== '' && startTime > endTime)
    ) {
        return ctx.json(
            { code: 400, msg: 'กรุณาระบุช่วงวันที่สำหรับรายการเรียกรับให้ถูกต้อง', data: null },
            400,
        )
    }

    const expressCode = typeof body.expressCode === 'string' ? body.expressCode : ''
    const pageIndex = body.pageIndex
    const pageSize = body.pageSize
    if (
        !VALID_EXPRESS_CODES.has(expressCode) ||
        typeof pageIndex !== 'number' ||
        !Number.isInteger(pageIndex) ||
        pageIndex < 1 ||
        typeof pageSize !== 'number' ||
        !Number.isInteger(pageSize) ||
        pageSize < 1 ||
        pageSize > 50
    ) {
        return ctx.json(
            { code: 400, msg: 'ตัวกรองรายการเรียกรับพัสดุไม่ถูกต้อง', data: null },
            400,
        )
    }

    const payload: PickupListPayload = {
        expressCode,
        startTime,
        endTime,
        pageIndex,
        pageSize,
    }
    const result = await fetchMysave<PickupListPayload, PickupListResult>(
        ctx,
        'POST',
        `${MYSAVE_BASE}/pickupInformation/queryPickupAnalysis`,
        payload,
        { signal: AbortSignal.timeout(20_000) },
    )
    return forwardJsonResult(ctx, result, 'ไม่สามารถโหลดประวัติการเรียกรับพัสดุได้')
})

mysave.post('/pickup-notice', async (ctx) => {
    const body = await ctx.req
        .json<Partial<PickupNoticePayload>>()
        .catch(() => null)

    if (!body) {
        return ctx.json(
            { code: 400, msg: 'ข้อมูลแจ้งเข้ารับพัสดุไม่ถูกต้อง', data: null },
            400,
        )
    }

    const expressCode = typeof body.expressCode === 'string' ? body.expressCode.trim().toUpperCase() : ''
    const estimateParcelNumber = typeof body.estimateParcelNumber === 'string'
        ? body.estimateParcelNumber.trim()
        : ''
    const parcelCount = Number(estimateParcelNumber)
    const srcName = typeof body.srcName === 'string' ? body.srcName.trim() : ''
    const srcPhone = typeof body.srcPhone === 'string' ? body.srcPhone.trim() : ''
    const srcDetailAddress = typeof body.srcDetailAddress === 'string' ? body.srcDetailAddress.trim() : ''
    const srcDistrictName = typeof body.srcDistrictName === 'string' ? body.srcDistrictName.trim() : ''
    const srcCityName = typeof body.srcCityName === 'string' ? body.srcCityName.trim() : ''
    const srcProvinceName = typeof body.srcProvinceName === 'string' ? body.srcProvinceName.trim() : ''
    const srcPostalCode = typeof body.srcPostalCode === 'string' ? body.srcPostalCode.trim() : ''

    if (expressCode !== 'FLASH') {
        return ctx.json(
            { code: 400, msg: 'รองรับการแจ้งเข้ารับเฉพาะขนส่ง FLASH เท่านั้น', data: null },
            400,
        )
    }

    if (
        !Number.isInteger(parcelCount) ||
        parcelCount < 1 ||
        !srcName ||
        !srcPhone ||
        !srcDetailAddress ||
        !srcDistrictName ||
        !srcCityName ||
        !srcProvinceName ||
        !srcPostalCode
    ) {
        return ctx.json(
            { code: 400, msg: 'กรุณากรอกข้อมูลการเรียกเข้ารับพัสดุให้ครบถ้วน', data: null },
            400,
        )
    }

    const payload: PickupNoticePayload = {
        estimateParcelNumber: String(parcelCount),
        expressCode: 'FLASH',
        remark: typeof body.remark === 'string' ? body.remark.trim() : '',
        srcCityName,
        srcDetailAddress,
        srcDistrictName,
        srcName,
        srcPhone,
        srcPostalCode,
        pno: typeof body.pno === 'string' ? body.pno.trim() : '',
        srcProvinceName,
        pickupStaffInfoId: typeof body.pickupStaffInfoId === 'string' ? body.pickupStaffInfoId.trim() : '',
        estimateTime: typeof body.estimateTime === 'string' ? body.estimateTime.trim() : '',
    }
    const result = await fetchMysave<PickupNoticePayload, PickupNoticeResult>(
        ctx,
        'POST',
        `${MYSAVE_BASE}/express/noticeCourierV2`,
        payload,
        { signal: AbortSignal.timeout(25_000) },
    )
    return forwardJsonResult(ctx, result, 'ไม่สามารถแจ้งขนส่งเข้ารับพัสดุได้')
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

    const result = await fetchMysave<RechargeListPayload, RechargeListResult>(
        ctx,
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
        const requestQr = (token: string) =>
            fetch(`${MYSAVE_BASE}/agentBillRecharge/recharge?${params.toString()}`, {
                method: 'GET',
                headers: { Authorization: token },
            })

        let response = await requestQr(ctx.get('token'))
        let contentType = response.headers.get('content-type') ?? ''

        if (response.status === 401) {
            const refreshed = await refreshMysaveToken(ctx)
            if (refreshed) {
                response = await requestQr(refreshed.token)
                contentType = response.headers.get('content-type') ?? ''
            }
        }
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
    const result = await fetchMysave<undefined, RechargeCheckResult>(
        ctx,
        'GET',
        `${MYSAVE_BASE}/agentBillRecharge/gbpay/queryPaymentResult`,
    )
    return forwardJsonResult(ctx, result, 'Failed to check payment result.')
})

mysave.post('/drop-off/unpick-list', async (ctx) => {
    const body = await ctx.req
        .json<Partial<QueryUnPickPkgListPayload>>()
        .catch(() => null)

    const pnos = Array.isArray(body?.pnos)
        ? body.pnos
              .filter((p): p is string => typeof p === 'string')
              .map((p) => p.trim().toUpperCase())
              .filter(Boolean)
        : []

    if (pnos.length === 0 || pnos.length > 500) {
        return ctx.json(
            { code: 400, msg: 'กรุณาระบุเลขพัสดุอย่างน้อย 1 รายการ (สูงสุด 500 รายการ)', data: null },
            400,
        )
    }

    const payload: QueryUnPickPkgListPayload = {
        pnos,
        isPrint: Boolean(body?.isPrint ?? false),
        dropOffPlatform: typeof body?.dropOffPlatform === 'string' && body.dropOffPlatform
            ? body.dropOffPlatform
            : 'FLASH',
        rebateMobile: typeof body?.rebateMobile === 'string' ? body.rebateMobile : '',
        pageIndex: typeof body?.pageIndex === 'number' && Number.isInteger(body.pageIndex) && body.pageIndex >= 1
            ? body.pageIndex
            : 1,
        pageSize: typeof body?.pageSize === 'number' && Number.isInteger(body.pageSize) && body.pageSize >= 1 && body.pageSize <= 500
            ? body.pageSize
            : 500,
    }

    const result = await fetchMysave<QueryUnPickPkgListPayload, QueryUnPickPkgListResult>(
        ctx,
        'POST',
        `${MYSAVE_BASE}/dropOff/flash/queryUnPickPkgList`,
        payload,
        { signal: AbortSignal.timeout(20_000) },
    )
    return forwardJsonResult(ctx, result, 'ไม่สามารถตรวจสอบเลขพัสดุ Drop-Off ได้')
})

mysave.post('/drop-off/pre-pick-list', async (ctx) => {
    const body = await ctx.req
        .json<Partial<QueryPrePickPkgListPayload>>()
        .catch(() => ({} as Partial<QueryPrePickPkgListPayload>))

    const payload: QueryPrePickPkgListPayload = {
        pno: typeof body?.pno === 'string' ? body.pno.trim().toUpperCase() : '',
        pageIndex: typeof body?.pageIndex === 'number' && Number.isInteger(body.pageIndex) && body.pageIndex >= 1
            ? body.pageIndex
            : 1,
        pageSize: typeof body?.pageSize === 'number' && Number.isInteger(body.pageSize) && body.pageSize >= 1 && body.pageSize <= 500
            ? body.pageSize
            : 500,
    }

    const result = await fetchMysave<QueryPrePickPkgListPayload, QueryPrePickPkgListResult>(
        ctx,
        'POST',
        `${MYSAVE_BASE}/dropOff/flash/queryPrePickPkgList`,
        payload,
        { signal: AbortSignal.timeout(20_000) },
    )
    return forwardJsonResult(ctx, result, 'ไม่สามารถโหลดรายการพัสดุที่รอยืนยันได้')
})

mysave.post('/drop-off/pickup', async (ctx) => {
    const body = await ctx.req
        .json<PickUpOrdersPayload>()
        .catch(() => null)

    if (!Array.isArray(body) || body.length === 0 || body.length > 500) {
        return ctx.json(
            { code: 400, msg: 'กรุณาเลือกรายการพัสดุอย่างน้อย 1 รายการ', data: null },
            400,
        )
    }

    const payload: PickUpOrdersPayload = []
    for (const item of body) {
        if (
            !item ||
            typeof item.id !== 'string' ||
            !item.id.trim() ||
            typeof item.isPrePickUp !== 'boolean' ||
            typeof item.pickUpWay !== 'number'
        ) {
            return ctx.json(
                { code: 400, msg: 'ข้อมูลพัสดุสำหรับดำเนินการไม่ถูกต้อง', data: null },
                400,
            )
        }
        payload.push({
            id: item.id.trim(),
            weight: String(item.weight ?? '1.000'),
            width: String(item.width ?? '1.00'),
            length: String(item.length ?? '1.00'),
            height: String(item.height ?? '1.00'),
            photo: typeof item.photo === 'string' ? item.photo : '',
            isPrePickUp: item.isPrePickUp,
            pickUpWay: item.pickUpWay,
        })
    }

    const result = await fetchMysave<PickUpOrdersPayload, PickUpOrdersResult>(
        ctx,
        'POST',
        `${MYSAVE_BASE}/dropOff/flash/pickUpOrders`,
        payload,
        { signal: AbortSignal.timeout(25_000) },
    )
    return forwardJsonResult(ctx, result, 'ไม่สามารถดำเนินการรับพัสดุ Drop-Off ได้')
})

mysave.post('/drop-off/list', async (ctx) => {
    const body = await ctx.req
        .json<Partial<QueryDropOffListPayload>>()
        .catch(() => null)

    if (!body || typeof body.pkgStatus !== 'number' || !Number.isInteger(body.pkgStatus)) {
        return ctx.json(
            { code: 400, msg: 'กรุณาระบุสถานะพัสดุ Drop-Off ให้ถูกต้อง', data: null },
            400,
        )
    }

    const pageIndex = body.pageIndex ?? 1
    const pageSize = body.pageSize ?? 10
    const startTime = typeof body.startTime === 'string' ? body.startTime : ''
    const endTime = typeof body.endTime === 'string' ? body.endTime : ''

    if (
        typeof pageIndex !== 'number' ||
        !Number.isInteger(pageIndex) ||
        pageIndex < 1 ||
        typeof pageSize !== 'number' ||
        !Number.isInteger(pageSize) ||
        pageSize < 1 ||
        pageSize > 100 ||
        (startTime !== '' && !isValidDateTime(startTime)) ||
        (endTime !== '' && !isValidDateTime(endTime)) ||
        (startTime !== '' && endTime !== '' && startTime > endTime)
    ) {
        return ctx.json(
            { code: 400, msg: 'ตัวกรองรายการพัสดุ Drop-Off ไม่ถูกต้อง', data: null },
            400,
        )
    }

    const agentResult = await resolveAgentId(ctx)
    if (!agentResult.ok) return agentResult.response

    const pnos = Array.isArray(body.pnos)
        ? body.pnos
              .filter((p): p is string => typeof p === 'string')
              .map((p) => p.trim().toUpperCase())
              .filter(Boolean)
        : []

    const payload: QueryDropOffListPayload = {
        agentId: agentResult.agentId,
        dropOffPlatform: typeof body.dropOffPlatform === 'string' && body.dropOffPlatform
            ? body.dropOffPlatform
            : 'FLASH',
        endTime,
        expressCode: typeof body.expressCode === 'string' ? body.expressCode : '',
        pkgStatus: body.pkgStatus,
        pnos,
        pageIndex,
        pageSize,
        srcName: typeof body.srcName === 'string' ? body.srcName.trim() : '',
        dstName: typeof body.dstName === 'string' ? body.dstName.trim() : '',
        startTime,
    }

    const result = await fetchMysave<QueryDropOffListPayload, QueryDropOffListResult>(
        ctx,
        'POST',
        `${MYSAVE_BASE}/dropOff/queryDropOffList`,
        payload,
        { signal: AbortSignal.timeout(20_000) },
    )
    return forwardJsonResult(ctx, result, 'ไม่สามารถโหลดรายการพัสดุ Drop-Off ได้')
})

mysave.post('/drop-off/print', async (ctx) => {
    const body = await ctx.req
        .json<Partial<PrintDropOffOrderPayload>>()
        .catch(() => null)

    const pkgIds = Array.isArray(body?.pkgIds)
        ? body.pkgIds
              .filter((id): id is string => typeof id === 'string')
              .map((id) => id.trim())
              .filter(Boolean)
        : []

    if (pkgIds.length === 0 || pkgIds.length > 100) {
        return ctx.json(
            { code: 400, msg: 'กรุณาเลือกรายการพัสดุสำหรับพิมพ์ใบปะหน้า (1-100 รายการ)', data: null },
            400,
        )
    }

    const result = await fetchMysave<PrintDropOffOrderPayload, PrintDropOffOrderResult>(
        ctx,
        'POST',
        `${MYSAVE_BASE}/dropOff/printDropOffOrder`,
        { pkgIds },
        { signal: AbortSignal.timeout(20_000) },
    )
    return forwardJsonResult(ctx, result, 'ไม่สามารถสร้างไฟล์ใบปะหน้า Drop-Off ได้')
})

export default mysave
