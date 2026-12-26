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

import type {
    AddCashCounterResult,
    AddressSearchPayload,
    AddressSearchResult,
    ArticleCategoryResult,
    CashCounterListPayload,
    CashCounterListResult,
    CashCounterOrderListResult,
    CheckoutCounterPayload,
    CheckoutCounterResult,
    CodInfoResult,
    CounterDetailResult,
    DeleteCounterOrderPayload,
    DeleteCounterOrderResult,
    ExpressSizeListPayload,
    ExpressSizeListResult,
    PrintUrlResult,
    PrintWayBillPayload,
    QueryCounterPriceResult,
    QueryFreightPayload,
    QueryFreightResult,
    RegionSearchResult,
    SaveOrUpdatePkgPayload,
    SaveOrUpdatePkgResult,
    UpdateCounterSenderPayload,
    UpdateCounterSenderResult,
    UserCertListResult,
    UserCertResult,
} from '../types/mysave/create-order'
import type { Result as PackageInfoResult } from '../types/mysave/package-info'

const MYSAVE_BASE = 'https://api.mysave.co/express_v2'
const MALIN_QUOTE_URL = 'https://thaipost.maskflow.online/api/rates/quote'
const MALIN_COD_FEE_RATE: Record<string, number> = {
    FLASH: 0.02,
    THAIPOST: 0.0321,
}
const VALID_EXPRESS_CODES = new Set(['', 'FLASH', 'KEX', 'THAIPOST'])

function roundMoney(value: number): number {
    return Math.round(value * 100) / 100
}

function computeMalinCodFee(express: MalinExpressCode, codAmount: number, mysaveCodServiceTotal: number): number {
    if (codAmount <= 0 && mysaveCodServiceTotal <= 0) return 0
    const rate = MALIN_COD_FEE_RATE[express]
    if (!rate || codAmount <= 0) return Math.ceil(mysaveCodServiceTotal)
    return Math.min(Math.ceil(mysaveCodServiceTotal), Math.ceil(roundMoney(codAmount * rate)))
}

type MalinExpressCode = 'KEX' | 'FLASH' | 'THAIPOST' | 'FLASHBULKY' | 'FLASHFRUIT'

function mapToMalinExpress(code?: string | null, name?: string | null): MalinExpressCode | null {
    const raw = (code ?? '').trim().toUpperCase().replace(/[\s_-]+/g, '')
    if (raw === 'KEX' || raw === 'KERRY' || raw === 'KERRYEXPRESS') return 'KEX'
    if (raw === 'FLASH' || raw === 'FLASHEXPRESS') return 'FLASH'
    if (raw === 'THAIPOST' || raw === 'THAILANDPOST') return 'THAIPOST'
    if (raw === 'FLASHBULKY') return 'FLASHBULKY'
    if (raw === 'FLASHFRUIT') return 'FLASHFRUIT'

    const upperName = (name ?? '').toUpperCase()
    if (upperName.includes('FLASHBULKY') || upperName.includes('FLASH BULKY')) return 'FLASHBULKY'
    if (upperName.includes('FLASHFRUIT') || upperName.includes('FLASH FRUIT')) return 'FLASHFRUIT'
    if (upperName.includes('KEX') || upperName.includes('KERRY')) return 'KEX'
    if (upperName.includes('FLASH')) return 'FLASH'
    if (upperName.includes('THAIPOST') || upperName.includes('ไปรษณีย์ไทย')) return 'THAIPOST'
    return null
}

type MalinQuoteInput = {
    express: MalinExpressCode
    zipcode: string
    weight: number
    size: number
    fallback: number
}

async function fetchMalinShopPrices(items: MalinQuoteInput[]): Promise<number[] | null> {
    if (items.length === 0) return []
    try {
        const res = await fetch(MALIN_QUOTE_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ items }),
            signal: AbortSignal.timeout(5_000),
        })
        if (!res.ok) return null
        const json = (await res.json()) as { data?: Array<{ express: string; price: number }> }
        if (!Array.isArray(json?.data)) return null
        return json.data.map((d) => Number(d.price || 0))
    } catch {
        return null
    }
}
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

    const counterOrderIdList = Array.isArray(body?.counterOrderIdList)
        ? body.counterOrderIdList
              .filter((id): id is string => typeof id === 'string')
              .map((id) => id.trim())
              .filter(Boolean)
        : undefined

    const payload: PrintReceiptPayload = counterOrderIdList && counterOrderIdList.length > 0
        ? { cashCounterId, counterOrderIdList }
        : { cashCounterId }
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

    const couponId = (ctx.req.query('couponId') ?? '').trim()

    const params = new URLSearchParams({
        amount: String(amount),
        remark: '',
        couponId,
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

// ==========================================
// Create Order & CashCounter (Catcher) Routes
// ==========================================

mysave.get('/user-cert-list', async (ctx) => {
    const mobile = (ctx.req.query('mobile') ?? '').trim()
    if (!mobile) {
        return ctx.json({ code: 400, msg: 'กรุณาระบุเบอร์โทรศัพท์', data: null }, 400)
    }
    const result = await fetchMysave<{ mobile: string }, UserCertListResult>(
        ctx,
        'GET',
        `${MYSAVE_BASE}/user/cert/getUserCertList`,
        { mobile },
        { signal: AbortSignal.timeout(15_000) },
    )
    return forwardJsonResult(ctx, result, 'ไม่สามารถค้นหาข้อมูลบัตรประชาชนผู้ส่งได้')
})

mysave.get('/user-cert', async (ctx) => {
    const mobile = (ctx.req.query('mobile') ?? '').trim()
    if (!mobile) {
        return ctx.json({ code: 400, msg: 'กรุณาระบุเบอร์โทรศัพท์', data: null }, 400)
    }
    const result = await fetchMysave<{ mobile: string }, UserCertResult>(
        ctx,
        'GET',
        `${MYSAVE_BASE}/user/cert/getUserCert`,
        { mobile },
        { signal: AbortSignal.timeout(15_000) },
    )
    return forwardJsonResult(ctx, result, 'ไม่สามารถค้นหาข้อมูลบัตรประชาชนผู้ส่งได้')
})

mysave.post('/address-search', async (ctx) => {
    const body = await ctx.req.json<Partial<AddressSearchPayload>>().catch(() => null)
    const mobile = typeof body?.mobile === 'string' ? body.mobile.trim() : ''
    const type = body?.type === 0 || body?.type === 1 ? body.type : 0
    if (!mobile) {
        return ctx.json({ code: 400, msg: 'กรุณาระบุเบอร์โทรศัพท์', data: null }, 400)
    }
    const payload: AddressSearchPayload = {
        mobile,
        pageIndex: typeof body?.pageIndex === 'number' && body.pageIndex > 0 ? body.pageIndex : 1,
        pageSize: typeof body?.pageSize === 'number' && body.pageSize > 0 ? Math.min(body.pageSize, 50) : 10,
        type,
    }
    const result = await fetchMysave<AddressSearchPayload, AddressSearchResult>(
        ctx,
        'POST',
        `${MYSAVE_BASE}/agentUserAddress/v2/recv_send_address`,
        payload,
        { signal: AbortSignal.timeout(15_000) },
    )
    return forwardJsonResult(ctx, result, 'ไม่สามารถค้นหาสมุดที่อยู่ได้')
})

mysave.get('/region-search', async (ctx) => {
    const searchKey = (ctx.req.query('searchKey') ?? '').trim()
    if (!searchKey) {
        return ctx.json({ code: 200, msg: 'ดำเนินการสำเร็จ', data: [] })
    }
    const result = await fetchMysave<{ searchKey: string }, RegionSearchResult>(
        ctx,
        'GET',
        `${MYSAVE_BASE}/regin/getReginListByKeyWords`,
        { searchKey },
        { signal: AbortSignal.timeout(15_000) },
    )
    return forwardJsonResult(ctx, result, 'ไม่สามารถค้นหาพื้นที่บริการได้')
})

mysave.get('/article-category', async (ctx) => {
    const result = await fetchMysave<{ country: string; category: number }, ArticleCategoryResult>(
        ctx,
        'GET',
        `${MYSAVE_BASE}/regin/getArticleCategory`,
        { country: 'TH', category: 0 },
        { signal: AbortSignal.timeout(15_000) },
    )
    return forwardJsonResult(ctx, result, 'ไม่สามารถโหลดประเภทสินค้าได้')
})

mysave.post('/express-size/list', async (ctx) => {
    const body = await ctx.req.json<Partial<ExpressSizeListPayload>>().catch(() => null)
    const payload: ExpressSizeListPayload = {
        pageIndex: typeof body?.pageIndex === 'number' && body.pageIndex > 0 ? body.pageIndex : 1,
        pageSize: typeof body?.pageSize === 'number' && body.pageSize > 0 ? Math.min(body.pageSize, 50) : 10,
        total: typeof body?.total === 'number' ? body.total : 0,
        sizeDescribe: typeof body?.sizeDescribe === 'string' ? body.sizeDescribe.trim() : '',
    }
    const result = await fetchMysave<ExpressSizeListPayload, ExpressSizeListResult>(
        ctx,
        'POST',
        `${MYSAVE_BASE}/agentExpressSize/getList`,
        payload,
        { signal: AbortSignal.timeout(15_000) },
    )
    return forwardJsonResult(ctx, result, 'ไม่สามารถโหลดขนาดกล่องได้')
})

mysave.get('/cod-info', async (ctx) => {
    const q = ctx.req.query()
    if (!q.mobile || !q.expressCode) {
        return ctx.json({ code: 400, msg: 'กรุณาระบุเบอร์โทรศัพท์และขนส่ง', data: null }, 400)
    }
    const result = await fetchMysave<Record<string, string | undefined>, CodInfoResult>(
        ctx,
        'GET',
        `${MYSAVE_BASE}/user/cert/getCodInfoByMobileAndExpressCode`,
        q,
        { signal: AbortSignal.timeout(15_000) },
    )
    return forwardJsonResult(ctx, result, 'ไม่สามารถตรวจสอบบัญชี COD ได้')
})

mysave.post('/freight/query', async (ctx) => {
    const body = await ctx.req.json<QueryFreightPayload>().catch(() => null)
    if (!body || !body.srcPostCode || !body.recPostCode || !body.weight) {
        return ctx.json({ code: 400, msg: 'กรุณากรอกข้อมูลผู้ส่ง ผู้รับ และน้ำหนักพัสดุให้ครบถ้วน', data: null }, 400)
    }
    const result = await fetchMysave<QueryFreightPayload, QueryFreightResult>(
        ctx,
        'POST',
        `${MYSAVE_BASE}/agentFreightDiscount/queryAgentFreightList`,
        body,
        { signal: AbortSignal.timeout(25_000) },
    )
    if (result.code === 200 && Array.isArray(result.data) && result.data.length > 0) {
        const size = Number(body.width || 0) + Number(body.length || 0) + Number(body.height || 0)
        const weight = Number(body.weight || 0)
        const zipcode = String(body.recPostCode || '').trim()
        const validDims =
            /^\d{5}$/.test(zipcode) &&
            Number.isFinite(weight) &&
            weight >= 0.01 &&
            weight <= 50 &&
            Number.isFinite(size) &&
            size >= 3 &&
            size <= 300

        if (validDims) {
            const quoteItems: MalinQuoteInput[] = []
            const quoteIndices: number[] = []
            result.data.forEach((f, idx) => {
                const express = mapToMalinExpress(f.expressCode, f.expressName)
                if (!express) return
                const fallback = Math.max(0, Number(f.userFreightFee ?? f.freightFee ?? 0))
                quoteItems.push({ express, zipcode, weight, size, fallback })
                quoteIndices.push(idx)
            })
            if (quoteItems.length > 0) {
                const prices = await fetchMalinShopPrices(quoteItems)
                if (prices && Array.isArray(result.data)) {
                    const options = result.data
                    const codAmount = Number(body.codAmount || 0)
                    quoteIndices.forEach((dataIdx, qIdx) => {
                        const shopFreight = prices[qIdx]
                        if (typeof shopFreight === 'number' && shopFreight > 0) {
                            const opt = options[dataIdx]
                            const express = quoteItems[qIdx].express
                            const mysaveCodTotal =
                                Number(opt.userCodServiceFee || 0) + Number(opt.userCodServiceTaxFee || 0)
                            const codFee = computeMalinCodFee(express, codAmount, mysaveCodTotal)
                            const extras =
                                Number(opt.userFuelFee || 0) +
                                Number(opt.userRemoteServiceFee || 0) +
                                Number(opt.userSpeedFee || 0) +
                                Number(opt.userInsuranceFee || 0) +
                                Number(opt.userInsuranceTaxFee || 0)
                            opt.shopPrice = roundMoney(shopFreight + codFee + extras)
                        }
                    })
                }
            }
        }
    }
    return forwardJsonResult(ctx, result, 'ไม่สามารถคำนวณค่าขนส่งได้')
})

mysave.post('/cashcounter/list', async (ctx) => {
    const body = await ctx.req.json<Partial<CashCounterListPayload>>().catch(() => null)
    const payload: CashCounterListPayload = {
        reference: 1,
        cashCounterId: typeof body?.cashCounterId === 'string' ? body.cashCounterId.trim() : '',
        payStatus: body?.payStatus ?? '',
        pageIndex: typeof body?.pageIndex === 'number' && body.pageIndex > 0 ? body.pageIndex : 1,
        pageSize: typeof body?.pageSize === 'number' && body.pageSize > 0 ? Math.min(body.pageSize, 50) : 12,
    }
    const result = await fetchMysave<CashCounterListPayload, CashCounterListResult>(
        ctx,
        'POST',
        `${MYSAVE_BASE}/cashcounter/getMoreCashCounter`,
        payload,
        { signal: AbortSignal.timeout(15_000) },
    )
    return forwardJsonResult(ctx, result, 'ไม่สามารถโหลดรายการ Catcher ได้')
})

mysave.post('/cashcounter/add', async (ctx) => {
    const result = await fetchMysave<{ reference: number }, AddCashCounterResult>(
        ctx,
        'POST',
        `${MYSAVE_BASE}/cashcounter/addCashCounter`,
        { reference: 1 },
        { signal: AbortSignal.timeout(15_000) },
    )
    return forwardJsonResult(ctx, result, 'ไม่สามารถสร้าง Catcher ใหม่ได้')
})

mysave.post('/cashcounter/update-sender', async (ctx) => {
    const body = await ctx.req.json<UpdateCounterSenderPayload>().catch(() => null)
    if (!body?.cashCounterId || !body.senderMobile || !body.senderName) {
        return ctx.json({ code: 400, msg: 'ข้อมูลผู้ส่งหรือรหัส Catcher ไม่ครบถ้วน', data: null }, 400)
    }
    const result = await fetchMysave<UpdateCounterSenderPayload, UpdateCounterSenderResult>(
        ctx,
        'POST',
        `${MYSAVE_BASE}/cashcounter/updateAgentCounterSender`,
        body,
        { signal: AbortSignal.timeout(15_000) },
    )
    return forwardJsonResult(ctx, result, 'ไม่สามารถอัปเดตข้อมูลผู้ส่งใน Catcher ได้')
})

mysave.post('/cashcounter/save-pkg', async (ctx) => {
    const body = await ctx.req.json<SaveOrUpdatePkgPayload>().catch(() => null)
    if (!body?.cashCounterId || !body.expressCode) {
        return ctx.json({ code: 400, msg: 'ข้อมูลพัสดุไม่ครบถ้วน', data: null }, 400)
    }
    const result = await fetchMysave<SaveOrUpdatePkgPayload, SaveOrUpdatePkgResult>(
        ctx,
        'POST',
        `${MYSAVE_BASE}/cashcounter/saveOrUpdatePkgInfo`,
        body,
        { signal: AbortSignal.timeout(20_000) },
    )
    return forwardJsonResult(ctx, result, 'ไม่สามารถบันทึกรายการพัสดุเข้า Catcher ได้')
})

mysave.post('/cashcounter/order-list', async (ctx) => {
    const body = await ctx.req.json<{ cashCounterId?: string; searchWord?: string }>().catch(() => null)
    const cashCounterId = typeof body?.cashCounterId === 'string' ? body.cashCounterId.trim() : ''
    if (!cashCounterId) {
        return ctx.json({ code: 400, msg: 'ไม่พบรหัส Catcher', data: null }, 400)
    }
    const result = await fetchMysave<
        { cashCounterId: string; isShow: number; searchWord: string },
        CashCounterOrderListResult
    >(
        ctx,
        'POST',
        `${MYSAVE_BASE}/cashcounter/getCashCounterOrderList`,
        {
            cashCounterId,
            isShow: 1,
            searchWord: typeof body?.searchWord === 'string' ? body.searchWord.trim() : '',
        },
        { signal: AbortSignal.timeout(15_000) },
    )
    if (
        result.code === 200 &&
        result.data &&
        Array.isArray(result.data.cashCounterOrderList) &&
        result.data.cashCounterOrderList.length > 0
    ) {
        const quoteItems: MalinQuoteInput[] = []
        const quoteIndices: number[] = []
        result.data.cashCounterOrderList.forEach((o, idx) => {
            const express = mapToMalinExpress(o.expressCode, o.expressName)
            const zipcode = String(o.recPostCode || '').trim()
            const weight = Number(o.weight || 0)
            const size = Number(o.width || 0) + Number(o.length || 0) + Number(o.height || 0)
            if (
                !express ||
                !/^\d{5}$/.test(zipcode) ||
                !Number.isFinite(weight) ||
                weight < 0.01 ||
                weight > 50 ||
                !Number.isFinite(size) ||
                size < 3 ||
                size > 300
            ) {
                return
            }
            const fallback = Math.max(0, Number(o.userFreightFee ?? o.userPayFee ?? 0))
            quoteItems.push({ express, zipcode, weight, size, fallback })
            quoteIndices.push(idx)
        })
        if (quoteItems.length > 0) {
            const prices = await fetchMalinShopPrices(quoteItems)
            if (prices && result.data) {
                const orders = result.data.cashCounterOrderList
                quoteIndices.forEach((orderIdx, qIdx) => {
                    const shopFreight = prices[qIdx]
                    if (typeof shopFreight === 'number' && shopFreight > 0) {
                        const ord = orders[orderIdx]
                        const express = quoteItems[qIdx].express
                        const mysaveCodTotal =
                            Number(ord.userCodServiceFee || 0) + Number(ord.userCodServiceTaxFee || 0)
                        const codFee = computeMalinCodFee(express, Number(ord.codAmount || 0), mysaveCodTotal)
                        const extras =
                            Number(ord.userFuelFee || 0) +
                            Number(ord.userRemoteServiceFee || 0) +
                            Number(ord.userSpeedFee || 0) +
                            Number(ord.userInsuranceFee || 0) +
                            Number(ord.userInsuranceTaxFee || 0)
                        ord.shopPrice = roundMoney(shopFreight + codFee + extras)
                    }
                })
            }
        }
    }
    return forwardJsonResult(ctx, result, 'ไม่สามารถโหลดรายการใน Catcher ได้')
})

mysave.get('/cashcounter/detail', async (ctx) => {
    const cashCounterId = (ctx.req.query('cashCounterId') ?? '').trim()
    if (!cashCounterId) {
        return ctx.json({ code: 400, msg: 'ไม่พบรหัส Catcher', data: null }, 400)
    }
    const result = await fetchMysave<{ cashCounterId: string }, CounterDetailResult>(
        ctx,
        'GET',
        `${MYSAVE_BASE}/cashcounter/getCounterDetail`,
        { cashCounterId },
        { signal: AbortSignal.timeout(15_000) },
    )
    return forwardJsonResult(ctx, result, 'ไม่สามารถโหลดรายละเอียด Catcher ได้')
})

mysave.post('/cashcounter/query-price', async (ctx) => {
    const body = await ctx.req
        .json<{ cashCounterId?: string; counterOrderIdList?: string[] }>()
        .catch(() => null)
    const cashCounterId = typeof body?.cashCounterId === 'string' ? body.cashCounterId.trim() : ''
    if (!cashCounterId) {
        return ctx.json({ code: 400, msg: 'ไม่พบรหัส Catcher', data: null }, 400)
    }
    const result = await fetchMysave<
        { cashCounterId: string; counterOrderIdList: string[] },
        QueryCounterPriceResult
    >(
        ctx,
        'POST',
        `${MYSAVE_BASE}/cashcounter/queryCounterPrice`,
        {
            cashCounterId,
            counterOrderIdList: Array.isArray(body?.counterOrderIdList) ? body.counterOrderIdList : [],
        },
        { signal: AbortSignal.timeout(15_000) },
    )
    return forwardJsonResult(ctx, result, 'ไม่สามารถคำนวณราคารวม Catcher ได้')
})

mysave.post('/cashcounter/delete-order', async (ctx) => {
    const body = await ctx.req.json<Partial<DeleteCounterOrderPayload>>().catch(() => null)
    const deleteOrderId = Array.isArray(body?.deleteOrderId)
        ? body.deleteOrderId.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
        : []
    if (deleteOrderId.length === 0) {
        return ctx.json({ code: 400, msg: 'กรุณาระบุรายการที่ต้องการลบ', data: null }, 400)
    }
    const result = await fetchMysave<DeleteCounterOrderPayload, DeleteCounterOrderResult>(
        ctx,
        'POST',
        `${MYSAVE_BASE}/cashcounter/deleteOrder`,
        {
            deleteOrderId,
            cancelReason: typeof body?.cancelReason === 'string' ? body.cancelReason : '',
        },
        { signal: AbortSignal.timeout(15_000) },
    )
    return forwardJsonResult(ctx, result, 'ไม่สามารถลบรายการพัสดุได้')
})

mysave.post('/cashcounter/checkout', async (ctx) => {
    const body = await ctx.req.json<Partial<CheckoutCounterPayload>>().catch(() => null)
    if (!body?.cashCounterId || !Array.isArray(body.counterOrderIdList) || body.counterOrderIdList.length === 0) {
        return ctx.json({ code: 400, msg: 'กรุณาเลือกรายการที่ต้องการชำระเงิน', data: null }, 400)
    }
    const agentResult = await resolveAgentId(ctx)
    if (!agentResult.ok) return agentResult.response

    const payload: CheckoutCounterPayload = {
        senderMobile: body.senderMobile ?? '',
        senderName: body.senderName ?? '',
        senderPct: body.senderPct ?? '',
        senderPostCode: body.senderPostCode ?? '',
        senderCertType: body.senderCertType ?? 1,
        senderAddress: body.senderAddress ?? '',
        senderDistrict: body.senderDistrict ?? '',
        senderCity: body.senderCity ?? '',
        senderProvince: body.senderProvince ?? '',
        senderAreaCode: body.senderAreaCode ?? '',
        senderTaxNum: body.senderTaxNum ?? '',
        cashCounterId: body.cashCounterId,
        senderEmail: body.senderEmail ?? '',
        isEdit: false,
        showSenderPhone: body.showSenderPhone ?? true,
        showSenderTax: body.showSenderTax ?? false,
        showSenderAddress: body.showSenderAddress ?? true,
        showPromotionText: 1,
        showPromotionLink: 1,
        showStoreTax: 1,
        showStoreName: 1,
        showStorePhone: 1,
        showStoreDistrict: 1,
        showStoreAddress: 1,
        promotionText: '',
        promotionLink: '',
        receiptSize: body.receiptSize ?? '58',
        agentId: agentResult.agentId,
        senderIdCardPic: '',
        counterOrderIdList: body.counterOrderIdList,
        hasUserDiscount: 0,
        userCounterDiscountType: '1',
        userCounterDiscount: 0,
        agentReceiveFee: 0,
        agentChargeFee: 0,
        sendReceipt: false,
        isNeedSplit: body.isNeedSplit ?? 1,
        userPayWay: 1,
    }
    const result = await fetchMysave<CheckoutCounterPayload, CheckoutCounterResult>(
        ctx,
        'POST',
        `${MYSAVE_BASE}/cashcounter/createParcelAndPayOrder`,
        payload,
        { signal: AbortSignal.timeout(45_000) },
    )
    return forwardJsonResult(ctx, result, 'ไม่สามารถชำระเงินและสร้างออเดอร์ได้')
})

mysave.post('/cashcounter/print-waybill', async (ctx) => {
    const body = await ctx.req.json<Partial<PrintWayBillPayload>>().catch(() => null)
    const cashCounterId = typeof body?.cashCounterId === 'string' ? body.cashCounterId.trim() : ''
    if (!cashCounterId) {
        return ctx.json({ code: 400, msg: 'ไม่พบรหัส Catcher สำหรับพิมพ์ใบปะหน้า', data: null }, 400)
    }
    const payload: PrintWayBillPayload = {
        cashCounterId,
        counterOrderIdList: Array.isArray(body?.counterOrderIdList) ? body.counterOrderIdList : [],
    }
    const result = await fetchMysave<PrintWayBillPayload, PrintUrlResult>(
        ctx,
        'POST',
        `${MYSAVE_BASE}/cashcounter/printPkgWayBill`,
        payload,
        { signal: AbortSignal.timeout(30_000) },
    )
    return forwardJsonResult(ctx, result, 'ไม่สามารถสร้างใบปะหน้ารวมของ Catcher ได้')
})

mysave.post('/cashcounter/print-label-by-pno', async (ctx) => {
    const body = await ctx.req.json<{ pnos?: string[] }>().catch(() => null)
    const pnos = Array.isArray(body?.pnos)
        ? body.pnos.filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
        : []
    if (pnos.length === 0) {
        return ctx.json({ code: 400, msg: 'ไม่พบเลขพัสดุสำหรับพิมพ์ใบปะหน้า', data: null }, 400)
    }
    const result = await fetchMysave<string[], PrintUrlResult>(
        ctx,
        'POST',
        `${MYSAVE_BASE}/express/printPkgWayBillByPno/V2`,
        pnos,
        { signal: AbortSignal.timeout(30_000) },
    )
    return forwardJsonResult(ctx, result, 'ไม่สามารถพิมพ์ใบปะหน้าพัสดุได้')
})

mysave.get('/package-info', async (ctx) => {
    const expressPkgNum = (ctx.req.query('expressPkgNum') ?? '').trim()
    if (!expressPkgNum) {
        return ctx.json({ code: 400, msg: 'กรุณาระบุเลขพัสดุ', data: null }, 400)
    }
    const result = await fetchMysave<{ expressPkgNum: string }, PackageInfoResult>(
        ctx,
        'GET',
        `${MYSAVE_BASE}/agentBillPkg/getByPkgNum`,
        { expressPkgNum },
        { signal: AbortSignal.timeout(15_000) },
    )
    return forwardJsonResult(ctx, result, 'ไม่สามารถโหลดรายละเอียดพัสดุได้')
})

export default mysave
