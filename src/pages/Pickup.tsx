import { useCallback, useEffect, useMemo, useRef, useState, type SubmitEvent } from 'react'
import session from '../../lib/session'
import { DatePicker } from '../components/DatePicker'
import { useInfo } from '../hooks/useInfo'
import type {
    Payload as MySavePickupAnalysisPayload,
    Result as PickupAnalysisResult,
} from '../../worker/types/mysave/pickup-analysis'
import type {
    Payload as PickupListPayload,
    Result as PickupListResult,
} from '../../worker/types/mysave/pickup-list'
import type {
    Payload as PickupNoticePayload,
    Result as PickupNoticeResult,
} from '../../worker/types/mysave/pickup-notice'
import type {
    Payload as PackageCountsPayload,
    Result as PackageCountsResult,
} from '../../worker/types/mysave/package-counts'

type PickupAnalysisPayload = Omit<MySavePickupAnalysisPayload, 'agentId'>
type AnalysisItem = PickupAnalysisResult['data'][number]
type PickupPageData = PickupListResult['data']
type PickupRecord = PickupPageData['records'][number]

type HistoryFilters = {
    expressCode: string
    startDate: string
    endDate: string
    pageSize: number
}

type NoticeFormState = {
    expressCode: 'FLASH'
    estimateParcelNumber: string
    remark: string
    estimateTime: string
    pickupStaffInfoId: string
    srcName: string
    srcPhone: string
    srcDetailAddress: string
    srcDistrictName: string
    srcCityName: string
    srcProvinceName: string
    srcPostalCode: string
}

const CARRIERS = ['FLASH', 'KEX', 'THAIPOST'] as const
const PAGE_SIZES = [10, 20, 50] as const
const REMARK_PRESETS = [
    'เข้ารับวันนี้ ~ 16:30-17:00 น.',
    'เข้ารับช่วงบ่าย',
    'พัสดุพร้อมเข้ารับแล้ว',
] as const

function getBangkokDateInput(date: Date): string {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Bangkok',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(date)
}

function shiftDate(date: string, days: number): string {
    const shifted = new Date(`${date}T00:00:00Z`)
    shifted.setUTCDate(shifted.getUTCDate() + days)
    return shifted.toISOString().slice(0, 10)
}

function getBangkokDateTimeNow(): string {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Bangkok',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
    }).formatToParts(new Date())

    const lookup = Object.fromEntries(parts.map((part) => [part.type, part.value]))
    const hour = lookup.hour === '24' ? '00' : lookup.hour
    return `${lookup.year}-${lookup.month}-${lookup.day} ${hour}:${lookup.minute}:${lookup.second}`
}

function createDefaultHistoryFilters(): HistoryFilters {
    return {
        expressCode: '',
        startDate: '',
        endDate: '',
        pageSize: 5,
    }
}

function formatDateTime(value: string | null | undefined): string {
    if (!value) return '—'
    const normalized = value.replace(' ', 'T')
    const date = new Date(
        /(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized)
            ? normalized
            : `${normalized}+07:00`,
    )
    if (Number.isNaN(date.getTime())) return value
    return new Intl.DateTimeFormat('th-TH', {
        timeZone: 'Asia/Bangkok',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    }).format(date)
}

function getSafeExternalUrl(url: string | null | undefined): string | null {
    if (!url?.trim()) return null
    try {
        const parsed = new URL(url, 'https://api.mysave.co')
        return ['https:', 'http:'].includes(parsed.protocol) ? parsed.toString() : null
    } catch {
        return null
    }
}

function getPickupStateStyle(status: number, stateText: string): string {
    const text = stateText.toLowerCase()
    if (text.includes('ยกเลิก') || text.includes('cancel') || status === 3 || status === 4) {
        return 'bg-rose-50 text-rose-700'
    }
    if (text.includes('สำเร็จ') || text.includes('เข้ารับแล้ว') || status === 2) {
        return 'bg-emerald-50 text-emerald-700'
    }
    if (text.includes('รอ') || status === 0 || status === 1) {
        return 'bg-amber-50 text-amber-800'
    }
    return 'bg-sky-50 text-sky-700'
}

export default function PickupPage() {
    const { info } = useInfo()
    const agentId = info?.id

    const [analysisDate, setAnalysisDate] = useState(() => getBangkokDateInput(new Date()))
    const [analysisRefresh, setAnalysisRefresh] = useState(0)
    const [analysisState, setAnalysisState] = useState<{
        key: string
        items: AnalysisItem[]
        error: string | null
    } | null>(null)

    const [filters, setFilters] = useState<HistoryFilters>(createDefaultHistoryFilters)
    const [draftFilters, setDraftFilters] = useState<HistoryFilters>(filters)
    const [filterError, setFilterError] = useState<string | null>(null)
    const [page, setPage] = useState(1)
    const [historyRefresh, setHistoryRefresh] = useState(0)
    const [historyState, setHistoryState] = useState<{
        key: string
        data: PickupPageData | null
        error: string | null
    } | null>(null)

    const [selectedRecord, setSelectedRecord] = useState<PickupRecord | null>(null)
    const [noticeOpen, setNoticeOpen] = useState(false)
    const [noticeSubmitting, setNoticeSubmitting] = useState(false)
    const [noticeError, setNoticeError] = useState<string | null>(null)
    const [noticeSuccess, setNoticeSuccess] = useState<string | null>(null)
    const [noticeForm, setNoticeForm] = useState<NoticeFormState>(() => ({
        expressCode: 'FLASH',
        estimateParcelNumber: '1',
        remark: REMARK_PRESETS[0],
        estimateTime: '',
        pickupStaffInfoId: '',
        srcName: 'พีระพันธุ์ ตะนัน',
        srcPhone: '0973098549',
        srcDetailAddress: '69/8 ตลาดมาลินพลาซ่า',
        srcDistrictName: info?.district || '',
        srcCityName: info?.city || '',
        srcProvinceName: info?.province || '',
        srcPostalCode: info?.postCode || '',
    }))

    const analysisKey = `${agentId ?? ''}|${analysisDate}|${analysisRefresh}`
    const analysisMatches = analysisState?.key === analysisKey
    const analysisLoading = Boolean(agentId) && !analysisMatches
    const activeAnalysisState = analysisMatches ? analysisState : analysisState
    const analysisItems = (activeAnalysisState?.items ?? []).filter((i) =>
        ['FLASH', 'THAIPOST', 'KERRY', 'MYSAVEFRUIT'].includes(i.expressCode),
    )
    const analysisError = agentId
        ? analysisMatches
            ? analysisState.error
            : null
        : 'ไม่พบข้อมูลร้านค้าสำหรับโหลดยอดเข้ารับ'

    const historyKey = JSON.stringify([
        agentId,
        filters.expressCode,
        filters.startDate,
        filters.endDate,
        filters.pageSize,
        page,
        historyRefresh,
    ])
    const historyMatches = historyState?.key === historyKey
    const historyLoading = Boolean(agentId) && !historyMatches
    const historyData = historyState?.data ?? null
    const historyError = agentId
        ? historyMatches
            ? historyState.error
            : null
        : 'ไม่พบข้อมูลร้านค้าสำหรับโหลดประวัติเรียกรับ'

    const packageCacheRef = useRef<{ key: string; promise: Promise<PackageCountsResult> } | null>(null)

    const getPackages = useCallback((agentId: string, today: string) => {
        const key = `${agentId}|${today}`
        if (packageCacheRef.current?.key === key) return packageCacheRef.current.promise
        const promise = (async () => {
            const client = new session.init()
            const result = await client.fetch<PackageCountsPayload, PackageCountsResult>(
                'POST',
                '/api/mysave/package-counts',
                {
                    startTime: `${shiftDate(today, -3)} 00:00:00`,
                    endTime: `${today} 23:59:59`,
                    pkgStatus: '12',
                },
            )
            if (result.code !== 200) {
                throw new Error(result.msg || 'ไม่สามารถโหลดจำนวนพัสดุได้')
            }
            return result as PackageCountsResult
        })()
        packageCacheRef.current = { key, promise }
        promise.catch(() => {
            if (packageCacheRef.current?.promise === promise) {
                packageCacheRef.current = null
            }
        })
        return promise
    }, [])

    useEffect(() => {
        if (!agentId) return
        let current = true
        const controller = new AbortController()
        const today = getBangkokDateInput(new Date())
        const dateParam = analysisDate === today
            ? getBangkokDateTimeNow()
            : `${analysisDate} 23:59:59`

        void (async () => {
            try {
                const client = new session.init()
                const result = await client.fetch<PickupAnalysisPayload, PickupAnalysisResult>(
                    'POST',
                    '/api/mysave/pickup-analysis',
                    {
                        date: dateParam,
                        pageIndex: 1,
                        pageSize: 20,
                    },
                    { signal: controller.signal },
                )

                if (!current) return
                if (result.code !== 200 || !Array.isArray(result.data)) {
                    setAnalysisState({
                        key: analysisKey,
                        items: [],
                        error: result.msg || 'ไม่สามารถโหลดสรุปยอดเข้ารับประจำวันได้',
                    })
                    return
                }

                const packages = await getPackages(agentId, today)
                if (!current) return

                for (const express of ['FLASH', 'THAIPOST', 'KERRY', 'MYSAVEFRUIT'] as const) {
                    const item = result.data.find((i) => i.expressCode === express)
                    if (item) {
                        const count = String(packages.data?.[express] ?? 0)
                        item.pkgCount = count
                        item.pkgPrintedCount = count
                    }
                }

                setAnalysisState({
                    key: analysisKey,
                    items: result.data,
                    error: null,
                })
            } catch (error) {
                if (!current) return
                setAnalysisState({
                    key: analysisKey,
                    items: [],
                    error: error instanceof Error ? error.message : 'ไม่สามารถโหลดสรุปยอดเข้ารับประจำวันได้',
                })
            }
        })()

        return () => {
            current = false
            controller.abort()
        }
    }, [agentId, analysisDate, analysisRefresh, analysisKey, getPackages])

    useEffect(() => {
        if (!agentId) return
        let current = true
        const controller = new AbortController()

        void (async () => {
            try {
                const client = new session.init()
                const result = await client.fetch<PickupListPayload, PickupListResult>(
                    'POST',
                    '/api/mysave/pickup-list',
                    {
                        expressCode: filters.expressCode,
                        startTime: filters.startDate ? `${filters.startDate} 00:00:00` : '',
                        endTime: filters.endDate ? `${filters.endDate} 23:59:59` : '',
                        pageIndex: page,
                        pageSize: filters.pageSize,
                    },
                    { signal: controller.signal },
                )

                if (!current) return
                if (result.code !== 200 || !result.data || !Array.isArray(result.data.records)) {
                    setHistoryState({
                        key: historyKey,
                        data: null,
                        error: result.msg || 'ไม่สามารถโหลดประวัติการเรียกรับพัสดุได้',
                    })
                    return
                }
                setHistoryState({
                    key: historyKey,
                    data: result.data,
                    error: null,
                })
            } catch (error) {
                if (!current) return
                setHistoryState({
                    key: historyKey,
                    data: null,
                    error: error instanceof Error ? error.message : 'ไม่สามารถโหลดประวัติการเรียกรับพัสดุได้',
                })
            }
        })()

        return () => {
            current = false
            controller.abort()
        }
    }, [agentId, filters, page, historyRefresh, historyKey])

    const recentStaffByCarrier = useMemo(() => {
        const map = new Map<string, Array<{ id: string; name: string; phone: string }>>()
        for (const record of historyData?.records ?? []) {
            const pickup = record.pickupInformation
            const staffId = pickup.pickupStaffInfoId || pickup.staffInfoId
            if (!staffId) continue
            const code = pickup.expressCode || record.expressCode
            const list = map.get(code) ?? []
            if (!list.some((item) => item.id === staffId)) {
                list.push({
                    id: staffId,
                    name: pickup.staffInfoName || 'พนักงานขนส่ง',
                    phone: pickup.staffInfoPhone || '',
                })
                map.set(code, list)
            }
        }
        return map
    }, [historyData?.records])

    function openNoticeModal(preset?: { pkgCount?: string }) {
        const defaultCount = preset?.pkgCount && Number(preset.pkgCount) > 0
            ? String(Number(preset.pkgCount))
            : '1'
        const knownStaff = recentStaffByCarrier.get('FLASH')?.[0]?.id ?? ''

        setNoticeForm({
            expressCode: 'FLASH',
            estimateParcelNumber: defaultCount,
            remark: REMARK_PRESETS[0],
            estimateTime: '',
            pickupStaffInfoId: knownStaff,
            srcName: noticeForm.srcName,
            srcPhone: noticeForm.srcPhone,
            srcDetailAddress: noticeForm.srcDetailAddress,
            srcDistrictName: info?.district || '',
            srcCityName: info?.city || '',
            srcProvinceName: info?.province || '',
            srcPostalCode: info?.postCode || '',
        })
        setNoticeError(null)
        setNoticeOpen(true)
    }

    async function handleNoticeSubmit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault()
        if (noticeSubmitting) return

        const count = Number(noticeForm.estimateParcelNumber)
        if (!Number.isInteger(count) || count < 1) {
            setNoticeError('กรุณาระบุจำนวนพัสดุเป็นตัวเลขตั้งแต่ 1 ขึ้นไป')
            return
        }

        if (
            !noticeForm.srcName.trim() ||
            !noticeForm.srcPhone.trim() ||
            !noticeForm.srcDetailAddress.trim() ||
            !noticeForm.srcDistrictName.trim() ||
            !noticeForm.srcCityName.trim() ||
            !noticeForm.srcProvinceName.trim() ||
            !noticeForm.srcPostalCode.trim()
        ) {
            setNoticeError('กรุณากรอกข้อมูลชื่อ เบอร์โทร และที่อยู่ผู้ส่งให้ครบถ้วน')
            return
        }

        setNoticeSubmitting(true)
        setNoticeError(null)
        try {
            const client = new session.init()
            const result = await client.fetch<PickupNoticePayload, PickupNoticeResult>(
                'POST',
                '/api/mysave/pickup-notice',
                {
                    expressCode: noticeForm.expressCode,
                    estimateParcelNumber: String(count),
                    remark: noticeForm.remark.trim(),
                    estimateTime: noticeForm.estimateTime.trim(),
                    pickupStaffInfoId: noticeForm.pickupStaffInfoId.trim(),
                    pno: '',
                    srcName: noticeForm.srcName.trim(),
                    srcPhone: noticeForm.srcPhone.trim(),
                    srcDetailAddress: noticeForm.srcDetailAddress.trim(),
                    srcDistrictName: noticeForm.srcDistrictName.trim(),
                    srcCityName: noticeForm.srcCityName.trim(),
                    srcProvinceName: noticeForm.srcProvinceName.trim(),
                    srcPostalCode: noticeForm.srcPostalCode.trim(),
                },
            )

            if (result.code !== 200 || !Array.isArray(result.data)) {
                setNoticeError(result.msg || 'ไม่สามารถแจ้งขนส่งเข้ารับพัสดุได้')
                return
            }

            const first = result.data[0]
            const staffSummary = first?.staffInfoName
                ? ` พนักงาน: ${first.staffInfoName}${first.staffInfoPhone ? ` (${first.staffInfoPhone})` : ''}`
                : ''
            const ticketSummary = first?.ticketId ? ` เลขที่คำขอ: ${first.ticketId}` : ''
            setNoticeSuccess(`แจ้ง ${noticeForm.expressCode} เข้ารับพัสดุสำเร็จ${ticketSummary}${staffSummary}`)
            setNoticeOpen(false)
            setAnalysisRefresh((current) => current + 1)
            setHistoryRefresh((current) => current + 1)
        } catch (error) {
            setNoticeError(error instanceof Error ? error.message : 'ไม่สามารถแจ้งขนส่งเข้ารับพัสดุได้')
        } finally {
            setNoticeSubmitting(false)
        }
    }

    function applyHistoryFilters(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault()
        if (draftFilters.startDate && draftFilters.endDate && draftFilters.startDate > draftFilters.endDate) {
            setFilterError('วันที่เริ่มต้นต้องไม่อยู่หลังวันที่สิ้นสุด')
            return
        }
        setFilterError(null)
        setPage(1)
        setFilters({ ...draftFilters })
    }

    function resetHistoryFilters() {
        const defaults = createDefaultHistoryFilters()
        setDraftFilters(defaults)
        setFilters(defaults)
        setFilterError(null)
        setPage(1)
    }

    const totalPages = Math.max(historyData?.pages ?? 1, 1)
    const suggestedStaff = recentStaffByCarrier.get(noticeForm.expressCode) ?? []

    return (
        <div className="mx-auto max-w-7xl space-y-6">
            <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                    <p className="text-sm font-medium text-[#168579]">จัดการการจัดส่ง</p>
                    <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#183C43]">
                        เรียกเข้ารับพัสดุ
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">
                        ตรวจสอบยอดพัสดุรอเข้ารับประจำวัน นัดหมายพนักงานขนส่ง และติดตามประวัติการเรียกรับ
                    </p>
                </div>
            </section>

            {noticeSuccess ? (
                <div
                    role="status"
                    className="flex items-start justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-3.5 text-sm font-medium text-emerald-900"
                >
                    <span>{noticeSuccess}</span>
                    <button
                        type="button"
                        onClick={() => setNoticeSuccess(null)}
                        aria-label="ปิดข้อความแจ้งเตือน"
                        className="shrink-0 cursor-pointer text-emerald-700 hover:text-emerald-950"
                    >
                        ✕
                    </button>
                </div>
            ) : null}

            <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h3 className="text-base font-bold text-[#183C43]">สรุปยอดรอเข้ารับประจำวัน</h3>
                        <p className="text-xs text-slate-500">เลือกวันที่เพื่อดูจำนวนพัสดุแยกตามขนส่งและสถานะการแจ้งเข้ารับ</p>
                    </div>
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                        <span>วันที่</span>
                        <div className="w-40">
                            <DatePicker
                                value={analysisDate}
                                onChange={setAnalysisDate}
                                ariaLabel="วันที่สรุปยอดรอเข้ารับ"
                                align="right"
                                className="h-9 rounded-lg border-slate-200 bg-white px-3 text-sm font-normal text-slate-700"
                            />
                        </div>
                    </div>
                </div>

                {analysisError ? (
                    <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800">
                        {analysisError}
                    </div>
                ) : analysisLoading && !analysisState ? (
                    <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
                        {[0, 1, 2, 3].map((item) => (
                            <div key={item} className="space-y-3 rounded-2xl border border-[#DCE9E7] bg-white p-4">
                                <span className="block h-20 w-full rounded-xl bg-slate-100 motion-safe:animate-pulse motion-reduce:animate-none" />
                                <div className="flex items-center justify-between">
                                    <span className="h-5 w-20 rounded bg-slate-200 motion-safe:animate-pulse motion-reduce:animate-none" />
                                    <span className="h-6 w-20 rounded-full bg-slate-100 motion-safe:animate-pulse motion-reduce:animate-none" />
                                </div>
                                <span className="block h-16 w-full rounded-xl bg-slate-100 motion-safe:animate-pulse motion-reduce:animate-none" />
                                <span className="block h-10 w-full rounded-xl bg-slate-100 motion-safe:animate-pulse motion-reduce:animate-none" />
                            </div>
                        ))}
                    </div>
                ) : analysisItems.length === 0 ? (
                    <div className="rounded-2xl border border-[#DCE9E7] bg-white px-6 py-8 text-center text-sm text-slate-500">
                        ยังไม่มีรายการพัสดุสำหรับวันที่เลือก
                    </div>
                ) : (
                    <div
                        className={`grid grid-cols-2 gap-4 transition-opacity md:grid-cols-3 lg:grid-cols-4 ${analysisLoading ? 'pointer-events-none opacity-60' : ''
                            }`}
                    >
                        {analysisItems.map((item, idx) => {
                            const logoUrl = getSafeExternalUrl(item.expressLogo)
                            const canNotice = item.expressCode === 'FLASH' && !item.isNotice && parseInt(item.pkgCount) > 0
                            return (
                                <article
                                    key={`${item.expressCode}-${idx}`}
                                    className="flex flex-col justify-between rounded-2xl border border-[#DCE9E7] bg-white p-4"
                                >
                                    <div className="space-y-3">
                                        {logoUrl ? (
                                            <div className="flex h-20 w-full items-center justify-center overflow-hidden rounded-xl border border-slate-100 bg-slate-50/60 p-2">
                                                <img
                                                    src={logoUrl}
                                                    alt={item.expressCode}
                                                    className="h-full w-full object-contain"
                                                />
                                            </div>
                                        ) : (
                                            <div className="flex h-20 w-full items-center justify-center rounded-xl bg-[#E5F3F0] text-lg font-bold tracking-wide text-[#126E65]">
                                                {item.expressCode}
                                            </div>
                                        )}

                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <h4 className="truncate font-bold text-[#183C43]">{item.expressCode}</h4>
                                            </div>
                                            <span
                                                className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${item.isNotice
                                                    ? 'bg-emerald-50 text-emerald-700'
                                                    : 'bg-amber-50 text-amber-800'
                                                    }`}
                                            >
                                                {item.isNotice ? 'แจ้งเข้ารับแล้ว' : item.expressCode === 'FLASH' ? 'รอแจ้งเข้ารับ' : 'เรียกอัตโนมัติ'}
                                            </span>
                                        </div>

                                        <div className="grid grid-cols-2 gap-2.5 rounded-xl bg-[#F4F8F7] p-3">
                                            <div>
                                                <p className="text-[11px] text-slate-500">จำนวนพัสดุ</p>
                                                <p className="mt-0.5 text-lg font-bold tabular-nums text-[#183C43]">
                                                    {item.pkgCount || '0'} <span className="text-xs font-medium text-slate-500">ชิ้น</span>
                                                </p>
                                            </div>
                                            <div>
                                                <p className="text-[11px] text-slate-500">พิมพ์ใบปะหน้าแล้ว</p>
                                                <p className="mt-0.5 text-lg font-bold tabular-nums text-[#168579]">
                                                    {item.pkgPrintedCount || '0'} <span className="text-xs font-medium text-slate-500">ชิ้น</span>
                                                </p>
                                            </div>
                                        </div>

                                        {item.expressTelephone || item.expressAddress || item.pickUpAddress ? (
                                            <div className="space-y-1 text-xs text-slate-500">
                                                {item.expressTelephone ? (
                                                    <p className="tabular-nums">โทรสาขา: {item.expressTelephone}</p>
                                                ) : null}
                                                {item.pickUpAddress || item.expressAddress ? (
                                                    <p className="line-clamp-2">{item.pickUpAddress || item.expressAddress}</p>
                                                ) : null}
                                            </div>
                                        ) : null}
                                    </div>

                                    <button
                                        type="button"
                                        disabled={!canNotice}
                                        onClick={() => {
                                            if (canNotice) {
                                                openNoticeModal({ pkgCount: item.pkgCount })
                                            }
                                        }}
                                        className="mt-4 flex h-10 w-full cursor-pointer items-center justify-center rounded-xl border border-[#9BCBC3] bg-[#F0F8F6] text-sm font-semibold text-[#126E65] transition hover:bg-[#168579] hover:text-white disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
                                    >
                                        {item.expressCode === 'FLASH' ? `เรียกพนักงาน ${item.expressCode}` : 'เรียกเข้ารับอัตโนมัติ'}
                                    </button>
                                </article>
                            )
                        })}
                    </div>
                )}
            </section>

            <section className="space-y-4">
                <div>
                    <h3 className="text-base font-bold text-[#183C43]">ประวัติการเรียกเข้ารับพัสดุ</h3>
                    <p className="text-xs text-slate-500">ติดตามสถานะ Ticket พนักงานขนส่ง และรายละเอียดพัสดุที่นัดรับ</p>
                </div>

                <div className="rounded-2xl border border-[#DCE9E7] bg-white p-4 sm:p-5">
                    <form onSubmit={applyHistoryFilters} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <label className="text-xs font-semibold text-slate-600">
                            ขนส่ง
                            <span className="relative mt-1.5 block">
                                <select
                                    value={draftFilters.expressCode}
                                    onChange={(event) => setDraftFilters((curr) => ({ ...curr, expressCode: event.target.value }))}
                                    className="h-10 w-full cursor-pointer appearance-none rounded-lg border border-slate-200 bg-white pr-9 pl-3 text-sm font-normal text-slate-800 outline-hidden focus:border-[#168579] focus:ring-3 focus:ring-[#168579]/15"
                                >
                                    <option value="">ทุกบริษัท</option>
                                    {CARRIERS.map((code) => (
                                        <option key={code} value={code}>{code}</option>
                                    ))}
                                </select>
                                <span
                                    className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400"
                                    aria-hidden="true"
                                >
                                    <svg viewBox="0 0 20 20" fill="currentColor" className="size-4">
                                        <path
                                            fillRule="evenodd"
                                            d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.168l3.71-3.938a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z"
                                            clipRule="evenodd"
                                        />
                                    </svg>
                                </span>
                            </span>
                        </label>
                        <div className="text-xs font-semibold text-slate-600">
                            <span>วันที่เริ่มต้น (ไม่บังคับ)</span>
                            <div className="mt-1.5">
                                <DatePicker
                                    value={draftFilters.startDate}
                                    onChange={(startDate) => setDraftFilters((curr) => ({ ...curr, startDate }))}
                                    placeholder="เลือกวันที่เริ่มต้น"
                                    ariaLabel="วันที่เริ่มต้น"
                                    clearable
                                    className="h-10 rounded-lg border-slate-200 bg-white px-3 text-sm font-normal text-slate-800"
                                />
                            </div>
                        </div>
                        <div className="text-xs font-semibold text-slate-600">
                            <span>วันที่สิ้นสุด (ไม่บังคับ)</span>
                            <div className="mt-1.5">
                                <DatePicker
                                    value={draftFilters.endDate}
                                    onChange={(endDate) => setDraftFilters((curr) => ({ ...curr, endDate }))}
                                    placeholder="เลือกวันที่สิ้นสุด"
                                    ariaLabel="วันที่สิ้นสุด"
                                    clearable
                                    className="h-10 rounded-lg border-slate-200 bg-white px-3 text-sm font-normal text-slate-800"
                                />
                            </div>
                        </div>
                        <label className="text-xs font-semibold text-slate-600">
                            แสดงต่อหน้า
                            <span className="relative mt-1.5 block">
                                <select
                                    value={draftFilters.pageSize}
                                    onChange={(event) => setDraftFilters((curr) => ({ ...curr, pageSize: Number(event.target.value) }))}
                                    className="h-10 w-full cursor-pointer appearance-none rounded-lg border border-slate-200 bg-white pr-9 pl-3 text-sm font-normal text-slate-800 outline-hidden focus:border-[#168579] focus:ring-3 focus:ring-[#168579]/15"
                                >
                                    {PAGE_SIZES.map((size) => (
                                        <option key={size} value={size}>{size}</option>
                                    ))}
                                </select>
                                <span
                                    className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400"
                                    aria-hidden="true"
                                >
                                    <svg viewBox="0 0 20 20" fill="currentColor" className="size-4">
                                        <path
                                            fillRule="evenodd"
                                            d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.168l3.71-3.938a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z"
                                            clipRule="evenodd"
                                        />
                                    </svg>
                                </span>
                            </span>
                        </label>
                        <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-4">
                            <button
                                type="submit"
                                className="inline-flex h-10 cursor-pointer items-center justify-center rounded-lg bg-[#183C43] px-5 text-sm font-semibold text-white transition hover:bg-[#126E65]"
                            >
                                ค้นหา
                            </button>
                            <button
                                type="button"
                                onClick={resetHistoryFilters}
                                className="inline-flex h-10 cursor-pointer items-center justify-center rounded-lg px-4 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                            >
                                ล้างตัวกรอง
                            </button>
                        </div>
                    </form>
                    {filterError ? (
                        <p role="alert" className="mt-3 text-sm font-medium text-rose-700">{filterError}</p>
                    ) : null}
                </div>

                {historyError ? (
                    <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800">
                        {historyError}
                    </div>
                ) : historyLoading && !historyState ? (
                    <div role="status" aria-label="กำลังโหลดประวัติการเรียกรับพัสดุ">
                        <div className="hidden overflow-hidden rounded-2xl border border-[#DCE9E7] bg-white md:block" aria-hidden="true">
                            <table className="w-full min-w-230 text-left text-sm">
                                <thead className="bg-[#F4F8F7] text-xs font-semibold text-slate-500">
                                    <tr>
                                        <th className="px-5 py-3.5">วันที่แจ้ง / Ticket</th>
                                        <th className="px-5 py-3.5">ขนส่ง</th>
                                        <th className="px-5 py-3.5">สถานะ</th>
                                        <th className="px-5 py-3.5">พนักงานเข้ารับ</th>
                                        <th className="px-5 py-3.5">จำนวนพัสดุ</th>
                                        <th className="px-5 py-3.5">หมายเหตุ</th>
                                        <th className="px-5 py-3.5 text-right">รายละเอียด</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {[0, 1, 2, 3, 4].map((row) => (
                                        <tr key={row}>
                                            <td className="px-5 py-3.5">
                                                <div className="space-y-1.5">
                                                    <span className="block h-4 w-32 rounded bg-slate-200 motion-safe:animate-pulse motion-reduce:animate-none" />
                                                    <span className="block h-3 w-24 rounded bg-slate-100 motion-safe:animate-pulse motion-reduce:animate-none" />
                                                </div>
                                            </td>
                                            <td className="px-5 py-3.5">
                                                <span className="block h-4 w-16 rounded bg-slate-200 motion-safe:animate-pulse motion-reduce:animate-none" />
                                            </td>
                                            <td className="px-5 py-3.5">
                                                <span className="block h-6 w-24 rounded-full bg-slate-100 motion-safe:animate-pulse motion-reduce:animate-none" />
                                            </td>
                                            <td className="px-5 py-3.5">
                                                <div className="space-y-1.5">
                                                    <span className="block h-4 w-28 rounded bg-slate-200 motion-safe:animate-pulse motion-reduce:animate-none" />
                                                    <span className="block h-3 w-20 rounded bg-slate-100 motion-safe:animate-pulse motion-reduce:animate-none" />
                                                </div>
                                            </td>
                                            <td className="px-5 py-3.5">
                                                <span className="block h-4 w-12 rounded bg-slate-100 motion-safe:animate-pulse motion-reduce:animate-none" />
                                            </td>
                                            <td className="px-5 py-3.5">
                                                <span className="block h-4 w-24 rounded bg-slate-100 motion-safe:animate-pulse motion-reduce:animate-none" />
                                            </td>
                                            <td className="px-5 py-3.5 text-right">
                                                <span className="ml-auto block h-8 w-20 rounded-xl bg-slate-100 motion-safe:animate-pulse motion-reduce:animate-none" />
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <div className="space-y-3 md:hidden" aria-hidden="true">
                            {[0, 1, 2].map((card) => (
                                <div key={card} className="space-y-3 rounded-2xl border border-[#DCE9E7] bg-white p-4">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="space-y-1.5">
                                            <span className="block h-4 w-32 rounded bg-slate-200 motion-safe:animate-pulse motion-reduce:animate-none" />
                                            <span className="block h-3 w-24 rounded bg-slate-100 motion-safe:animate-pulse motion-reduce:animate-none" />
                                        </div>
                                        <span className="block h-6 w-20 rounded-full bg-slate-100 motion-safe:animate-pulse motion-reduce:animate-none" />
                                    </div>
                                    <div className="grid grid-cols-2 gap-2">
                                        <span className="block h-4 w-24 rounded bg-slate-100 motion-safe:animate-pulse motion-reduce:animate-none" />
                                        <span className="block h-4 w-20 rounded bg-slate-100 motion-safe:animate-pulse motion-reduce:animate-none" />
                                    </div>
                                    <span className="block h-9 w-full rounded-xl bg-slate-100 motion-safe:animate-pulse motion-reduce:animate-none" />
                                </div>
                            ))}
                        </div>
                    </div>
                ) : historyData?.records.length ? (
                    <div className={`transition-opacity ${historyLoading ? 'pointer-events-none opacity-60' : ''}`}>
                        <div className="hidden overflow-hidden rounded-2xl border border-[#DCE9E7] bg-white md:block">
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-230 text-left text-sm">
                                    <thead className="bg-[#F4F8F7] text-xs font-semibold text-slate-500">
                                        <tr>
                                            <th className="px-5 py-3.5">วันที่แจ้ง / Ticket</th>
                                            <th className="px-5 py-3.5">ขนส่ง</th>
                                            <th className="px-5 py-3.5">สถานะ</th>
                                            <th className="px-5 py-3.5">พนักงานเข้ารับ</th>
                                            <th className="px-5 py-3.5">จำนวนพัสดุ</th>
                                            <th className="px-5 py-3.5">หมายเหตุ</th>
                                            <th className="px-5 py-3.5 text-right">รายละเอียด</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {historyData.records.map((record) => {
                                            const pickup = record.pickupInformation
                                            return (
                                                <tr key={pickup.id} className="hover:bg-slate-50/70">
                                                    <td className="px-5 py-3.5">
                                                        <p className="text-xs tabular-nums text-slate-600">
                                                            {formatDateTime(pickup.createTime)}
                                                        </p>
                                                        {pickup.ticketPickupId ? (
                                                            <p className="mt-1 font-mono text-xs font-semibold text-[#126E65]">
                                                                #{pickup.ticketPickupId}
                                                            </p>
                                                        ) : null}
                                                    </td>
                                                    <td className="px-5 py-3.5 font-semibold text-slate-800">
                                                        {record.expressName || pickup.expressCode || record.expressCode}
                                                    </td>
                                                    <td className="px-5 py-3.5">
                                                        <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${getPickupStateStyle(pickup.status, pickup.stateText || '')}`}>
                                                            {pickup.stateText || `สถานะ ${pickup.status}`}
                                                        </span>
                                                        {pickup.timeoutAtText ? (
                                                            <p className="mt-1 text-[11px] text-slate-500">{pickup.timeoutAtText}</p>
                                                        ) : null}
                                                    </td>
                                                    <td className="px-5 py-3.5">
                                                        <p className="font-medium text-slate-800">{pickup.staffInfoName || '—'}</p>
                                                        {pickup.staffInfoPhone ? (
                                                            <a
                                                                href={`tel:${pickup.staffInfoPhone}`}
                                                                className="mt-0.5 inline-block text-xs tabular-nums text-[#126E65] underline decoration-[#9BCBC3] underline-offset-2"
                                                            >
                                                                {pickup.staffInfoPhone}
                                                            </a>
                                                        ) : null}
                                                    </td>
                                                    <td className="px-5 py-3.5 tabular-nums">
                                                        <p className="font-semibold text-slate-800">
                                                            {record.pkgCount || pickup.estimateParcelNumber || '0'} ชิ้น
                                                        </p>
                                                        <p className="text-xs text-slate-500">
                                                            พิมพ์แล้ว {record.pkgPrintedCount || '0'}
                                                        </p>
                                                    </td>
                                                    <td className="max-w-56 px-5 py-3.5 text-xs text-slate-600">
                                                        <p className="line-clamp-2">
                                                            {pickup.remark || pickup.ticketMessage || pickup.cancelReasonText || '—'}
                                                        </p>
                                                    </td>
                                                    <td className="px-5 py-3.5 text-right">
                                                        <button
                                                            type="button"
                                                            onClick={() => setSelectedRecord(record)}
                                                            className="inline-flex h-8 cursor-pointer items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:border-[#9BCBC3] hover:text-[#126E65]"
                                                        >
                                                            ดูข้อมูล
                                                        </button>
                                                    </td>
                                                </tr>
                                            )
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        <div className="space-y-3 md:hidden">
                            {historyData.records.map((record) => {
                                const pickup = record.pickupInformation
                                return (
                                    <article
                                        key={pickup.id}
                                        className="rounded-2xl border border-[#DCE9E7] bg-white p-4"
                                    >
                                        <div className="flex items-start justify-between gap-3">
                                            <div>
                                                <p className="text-xs tabular-nums text-slate-500">
                                                    {formatDateTime(pickup.createTime)}
                                                </p>
                                                <p className="mt-1 font-bold text-[#183C43]">
                                                    {record.expressName || pickup.expressCode || record.expressCode}
                                                </p>
                                                {pickup.ticketPickupId ? (
                                                    <p className="mt-0.5 font-mono text-xs text-[#126E65]">
                                                        #{pickup.ticketPickupId}
                                                    </p>
                                                ) : null}
                                            </div>
                                            <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${getPickupStateStyle(pickup.status, pickup.stateText || '')}`}>
                                                {pickup.stateText || `สถานะ ${pickup.status}`}
                                            </span>
                                        </div>

                                        <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-sm">
                                            <div>
                                                <p className="text-xs text-slate-500">พนักงานเข้ารับ</p>
                                                <p className="mt-0.5 font-medium text-slate-800">{pickup.staffInfoName || '—'}</p>
                                                {pickup.staffInfoPhone ? (
                                                    <a href={`tel:${pickup.staffInfoPhone}`} className="text-xs tabular-nums text-[#126E65]">
                                                        {pickup.staffInfoPhone}
                                                    </a>
                                                ) : null}
                                            </div>
                                            <div>
                                                <p className="text-xs text-slate-500">จำนวนพัสดุ</p>
                                                <p className="mt-0.5 font-semibold tabular-nums text-slate-800">
                                                    {record.pkgCount || pickup.estimateParcelNumber || '0'} ชิ้น
                                                </p>
                                            </div>
                                        </div>

                                        {pickup.remark || pickup.ticketMessage ? (
                                            <p className="mt-2.5 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
                                                {pickup.remark || pickup.ticketMessage}
                                            </p>
                                        ) : null}

                                        <button
                                            type="button"
                                            onClick={() => setSelectedRecord(record)}
                                            className="mt-3 h-9 w-full cursor-pointer rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                        >
                                            ดูรายละเอียด
                                        </button>
                                    </article>
                                )
                            })}
                        </div>

                        {historyData.total > 0 ? (
                            <nav
                                aria-label="แบ่งหน้าประวัติการเรียกรับพัสดุ"
                                className="flex items-center justify-between gap-3 rounded-2xl border border-[#DCE9E7] bg-white px-4 py-3 text-sm"
                            >
                                <button
                                    type="button"
                                    disabled={page <= 1 || historyLoading}
                                    onClick={() => setPage((curr) => Math.max(1, curr - 1))}
                                    className="h-9 cursor-pointer rounded-lg px-3 font-semibold text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                    ก่อนหน้า
                                </button>
                                <span className="text-xs tabular-nums text-slate-500">
                                    หน้า {page} จาก {totalPages} (ทั้งหมด {historyData.total} รายการ)
                                </span>
                                <button
                                    type="button"
                                    disabled={page >= totalPages || historyLoading}
                                    onClick={() => setPage((curr) => Math.min(totalPages, curr + 1))}
                                    className="h-9 cursor-pointer rounded-lg px-3 font-semibold text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                    ถัดไป
                                </button>
                            </nav>
                        ) : null}
                    </div>
                ) : (
                    <div className="rounded-2xl border border-[#DCE9E7] bg-white px-6 py-12 text-center text-sm text-slate-500">
                        ไม่พบประวัติการเรียกเข้ารับพัสดุในช่วงวันที่ที่เลือก
                    </div>
                )}
            </section>

            {noticeOpen ? (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget && !noticeSubmitting) {
                            setNoticeOpen(false)
                        }
                    }}
                >
                    <section
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="pickup-notice-title"
                        className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl sm:p-6"
                    >
                        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
                            <div>
                                <h3 id="pickup-notice-title" className="text-lg font-bold text-[#183C43]">
                                    แจ้งขนส่งเข้ารับพัสดุ
                                </h3>
                                <p className="mt-0.5 text-xs text-slate-500">
                                    ส่งคำขอเรียกรถเข้ารับพัสดุไปยังระบบ Mysave Express
                                </p>
                            </div>
                            <button
                                type="button"
                                disabled={noticeSubmitting}
                                onClick={() => setNoticeOpen(false)}
                                aria-label="ปิดหน้าต่าง"
                                className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                            >
                                ✕
                            </button>
                        </div>

                        <form onSubmit={handleNoticeSubmit} className="mt-4 space-y-4">
                            <div className="grid gap-3 sm:grid-cols-2">
                                <div className="text-xs font-semibold text-slate-600">
                                    บริษัทขนส่ง
                                    <div className="mt-1.5 flex h-10 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-[#183C43]">
                                        FLASH (รองรับเฉพาะ FLASH)
                                    </div>
                                </div>
                                <label className="text-xs font-semibold text-slate-600">
                                    จำนวนพัสดุโดยประมาณ (ชิ้น)
                                    <input
                                        type="number"
                                        min={1}
                                        required
                                        value={noticeForm.estimateParcelNumber}
                                        onChange={(event) => setNoticeForm((curr) => ({ ...curr, estimateParcelNumber: event.target.value }))}
                                        className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal tabular-nums text-slate-800 outline-hidden focus:border-[#168579] focus:ring-3 focus:ring-[#168579]/15"
                                    />
                                </label>
                            </div>

                            <div>
                                <label className="text-xs font-semibold text-slate-600">
                                    หมายเหตุถึงพนักงานเข้ารับ
                                    <input
                                        type="text"
                                        value={noticeForm.remark}
                                        onChange={(event) => setNoticeForm((curr) => ({ ...curr, remark: event.target.value }))}
                                        placeholder="เช่น เข้ารับวันนี้ ~ 16:30-17:00 น."
                                        className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal text-slate-800 outline-hidden focus:border-[#168579] focus:ring-3 focus:ring-[#168579]/15"
                                    />
                                </label>
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                    {REMARK_PRESETS.map((preset) => (
                                        <button
                                            key={preset}
                                            type="button"
                                            onClick={() => setNoticeForm((curr) => ({ ...curr, remark: preset }))}
                                            className="cursor-pointer rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:border-[#9BCBC3] hover:text-[#126E65]"
                                        >
                                            {preset}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="grid gap-3 sm:grid-cols-2">
                                <label className="text-xs font-semibold text-slate-600">
                                    รหัสพนักงานเข้ารับ (ถ้าทราบ)
                                    <input
                                        type="text"
                                        value={noticeForm.pickupStaffInfoId}
                                        onChange={(event) => setNoticeForm((curr) => ({ ...curr, pickupStaffInfoId: event.target.value }))}
                                        placeholder="ไม่บังคับ"
                                        className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal text-slate-800 outline-hidden focus:border-[#168579] focus:ring-3 focus:ring-[#168579]/15"
                                    />
                                </label>
                                <label className="text-xs font-semibold text-slate-600">
                                    เวลานัดหมายโดยประมาณ
                                    <input
                                        type="text"
                                        value={noticeForm.estimateTime}
                                        onChange={(event) => setNoticeForm((curr) => ({ ...curr, estimateTime: event.target.value }))}
                                        placeholder="ไม่บังคับ"
                                        className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal text-slate-800 outline-hidden focus:border-[#168579] focus:ring-3 focus:ring-[#168579]/15"
                                    />
                                </label>
                            </div>

                            {suggestedStaff.length > 0 ? (
                                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                    <span className="text-slate-500">พนักงานล่าสุด:</span>
                                    {suggestedStaff.map((staff) => (
                                        <button
                                            key={staff.id}
                                            type="button"
                                            onClick={() => setNoticeForm((curr) => ({ ...curr, pickupStaffInfoId: staff.id }))}
                                            className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${noticeForm.pickupStaffInfoId === staff.id
                                                ? 'border-[#168579] bg-[#E5F3F0] text-[#126E65]'
                                                : 'border-slate-200 bg-white text-slate-600 hover:border-[#9BCBC3]'
                                                }`}
                                        >
                                            {staff.name} ({staff.id})
                                        </button>
                                    ))}
                                </div>
                            ) : null}

                            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                                <p className="text-xs font-bold text-slate-700">ข้อมูลสถานที่เข้ารับ</p>
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <label className="text-xs font-semibold text-slate-600">
                                        ชื่อผู้ส่ง / ร้านค้า
                                        <input
                                            type="text"
                                            required
                                            value={noticeForm.srcName}
                                            onChange={(event) => setNoticeForm((curr) => ({ ...curr, srcName: event.target.value }))}
                                            className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal text-slate-800 outline-hidden focus:border-[#168579]"
                                        />
                                    </label>
                                    <label className="text-xs font-semibold text-slate-600">
                                        เบอร์โทรติดต่อ
                                        <input
                                            type="tel"
                                            required
                                            value={noticeForm.srcPhone}
                                            onChange={(event) => setNoticeForm((curr) => ({ ...curr, srcPhone: event.target.value }))}
                                            className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal text-slate-800 outline-hidden focus:border-[#168579]"
                                        />
                                    </label>
                                    <label className="text-xs font-semibold text-slate-600 sm:col-span-2">
                                        ที่อยู่รายละเอียด
                                        <input
                                            type="text"
                                            required
                                            value={noticeForm.srcDetailAddress}
                                            onChange={(event) => setNoticeForm((curr) => ({ ...curr, srcDetailAddress: event.target.value }))}
                                            className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal text-slate-800 outline-hidden focus:border-[#168579]"
                                        />
                                    </label>
                                    <label className="text-xs font-semibold text-slate-600">
                                        ตำบล / แขวง
                                        <input
                                            type="text"
                                            required
                                            value={noticeForm.srcDistrictName}
                                            onChange={(event) => setNoticeForm((curr) => ({ ...curr, srcDistrictName: event.target.value }))}
                                            className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal text-slate-800 outline-hidden focus:border-[#168579]"
                                        />
                                    </label>
                                    <label className="text-xs font-semibold text-slate-600">
                                        อำเภอ / เขต
                                        <input
                                            type="text"
                                            required
                                            value={noticeForm.srcCityName}
                                            onChange={(event) => setNoticeForm((curr) => ({ ...curr, srcCityName: event.target.value }))}
                                            className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal text-slate-800 outline-hidden focus:border-[#168579]"
                                        />
                                    </label>
                                    <label className="text-xs font-semibold text-slate-600">
                                        จังหวัด
                                        <input
                                            type="text"
                                            required
                                            value={noticeForm.srcProvinceName}
                                            onChange={(event) => setNoticeForm((curr) => ({ ...curr, srcProvinceName: event.target.value }))}
                                            className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal text-slate-800 outline-hidden focus:border-[#168579]"
                                        />
                                    </label>
                                    <label className="text-xs font-semibold text-slate-600">
                                        รหัสไปรษณีย์
                                        <input
                                            type="text"
                                            required
                                            value={noticeForm.srcPostalCode}
                                            onChange={(event) => setNoticeForm((curr) => ({ ...curr, srcPostalCode: event.target.value }))}
                                            className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal tabular-nums text-slate-800 outline-hidden focus:border-[#168579]"
                                        />
                                    </label>
                                </div>
                            </div>

                            {noticeError ? (
                                <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                                    {noticeError}
                                </p>
                            ) : null}

                            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                                <button
                                    type="button"
                                    disabled={noticeSubmitting}
                                    onClick={() => setNoticeOpen(false)}
                                    className="h-10 cursor-pointer rounded-lg px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100"
                                >
                                    ยกเลิก
                                </button>
                                <button
                                    type="submit"
                                    disabled={noticeSubmitting}
                                    className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-[#183C43] px-5 text-sm font-semibold text-white transition hover:bg-[#126E65] disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                    {noticeSubmitting ? 'กำลังส่งคำขอ...' : 'ยืนยันแจ้งเข้ารับ'}
                                </button>
                            </div>
                        </form>
                    </section>
                </div>
            ) : null}

            {selectedRecord ? (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget) setSelectedRecord(null)
                    }}
                >
                    <section
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="pickup-detail-title"
                        className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl sm:p-6"
                    >
                        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
                            <div>
                                <h3 id="pickup-detail-title" className="text-lg font-bold text-[#183C43]">
                                    รายละเอียดการเรียกเข้ารับ
                                </h3>
                                <p className="mt-1 font-mono text-sm text-[#126E65]">
                                    {selectedRecord.expressName || selectedRecord.expressCode}
                                    {selectedRecord.pickupInformation.ticketPickupId
                                        ? ` · #${selectedRecord.pickupInformation.ticketPickupId}`
                                        : ''}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelectedRecord(null)}
                                aria-label="ปิดรายละเอียด"
                                className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                            >
                                ✕
                            </button>
                        </div>

                        <div className="mt-4 space-y-4 text-sm">
                            <div className="grid gap-3 rounded-xl bg-[#F4F8F7] p-4 sm:grid-cols-2">
                                <div>
                                    <p className="text-xs text-slate-500">สถานะ</p>
                                    <p className="mt-0.5 font-semibold text-slate-800">
                                        {selectedRecord.pickupInformation.stateText || `สถานะ ${selectedRecord.pickupInformation.status}`}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-xs text-slate-500">จำนวนพัสดุ</p>
                                    <p className="mt-0.5 font-semibold tabular-nums text-slate-800">
                                        {selectedRecord.pkgCount || selectedRecord.pickupInformation.estimateParcelNumber || '0'} ชิ้น
                                        (พิมพ์แล้ว {selectedRecord.pkgPrintedCount || '0'})
                                    </p>
                                </div>
                                <div>
                                    <p className="text-xs text-slate-500">พนักงานเข้ารับ</p>
                                    <p className="mt-0.5 font-medium text-slate-800">
                                        {selectedRecord.pickupInformation.staffInfoName || '—'}
                                        {selectedRecord.pickupInformation.staffInfoPhone
                                            ? ` (${selectedRecord.pickupInformation.staffInfoPhone})`
                                            : ''}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-xs text-slate-500">เวลานัดหมาย / เข้ารับ</p>
                                    <p className="mt-0.5 tabular-nums text-slate-800">
                                        {selectedRecord.pickupInformation.pickTime
                                            || selectedRecord.pickupInformation.estimateTime
                                            || formatDateTime(selectedRecord.pickupInformation.createTime)}
                                    </p>
                                </div>
                            </div>

                            <div className="space-y-1.5 border-t border-slate-100 pt-3">
                                <p className="text-xs font-semibold text-slate-500">สถานที่เข้ารับ</p>
                                <p className="font-medium text-slate-800">
                                    {selectedRecord.pickupInformation.srcName} · {selectedRecord.pickupInformation.srcPhone}
                                </p>
                                <p className="text-slate-600">
                                    {[
                                        selectedRecord.pickupInformation.srcDetailAddress,
                                        selectedRecord.pickupInformation.srcDistrictName,
                                        selectedRecord.pickupInformation.srcCityName,
                                        selectedRecord.pickupInformation.srcProvinceName,
                                        selectedRecord.pickupInformation.srcPostCode,
                                    ].filter(Boolean).join(' ')}
                                </p>
                            </div>

                            {selectedRecord.pickupInformation.remark || selectedRecord.pickupInformation.ticketMessage || selectedRecord.pickupInformation.cancelReasonText ? (
                                <div className="space-y-1 border-t border-slate-100 pt-3 text-xs text-slate-600">
                                    {selectedRecord.pickupInformation.remark ? (
                                        <p><span className="font-semibold text-slate-700">หมายเหตุ:</span> {selectedRecord.pickupInformation.remark}</p>
                                    ) : null}
                                    {selectedRecord.pickupInformation.ticketMessage ? (
                                        <p><span className="font-semibold text-slate-700">ข้อความระบบ:</span> {selectedRecord.pickupInformation.ticketMessage}</p>
                                    ) : null}
                                    {selectedRecord.pickupInformation.cancelReasonText ? (
                                        <p className="text-rose-700"><span className="font-semibold">เหตุผลยกเลิก:</span> {selectedRecord.pickupInformation.cancelReasonText}</p>
                                    ) : null}
                                </div>
                            ) : null}

                            {selectedRecord.expressPkgNumList?.length ? (
                                <div className="border-t border-slate-100 pt-3">
                                    <p className="mb-2 text-xs font-semibold text-slate-500">
                                        เลขพัสดุในรอบ ({selectedRecord.expressPkgNumList.length})
                                    </p>
                                    <div className="flex flex-wrap gap-1.5">
                                        {selectedRecord.expressPkgNumList.map((num) => (
                                            <span
                                                key={num}
                                                className="rounded-md bg-slate-100 px-2 py-1 font-mono text-xs text-slate-700"
                                            >
                                                {num}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            ) : null}

                            {selectedRecord.excelUrl?.length ? (
                                <div className="border-t border-slate-100 pt-3">
                                    <p className="mb-2 text-xs font-semibold text-slate-500">ไฟล์สรุปรายการ</p>
                                    <div className="flex flex-wrap gap-2">
                                        {selectedRecord.excelUrl.map((rawUrl, index) => {
                                            const safeUrl = getSafeExternalUrl(rawUrl)
                                            if (!safeUrl) return null
                                            return (
                                                <a
                                                    key={safeUrl}
                                                    href={safeUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex h-8 items-center rounded-lg border border-[#9BCBC3] bg-[#F0F8F6] px-3 text-xs font-semibold text-[#126E65] hover:bg-[#168579] hover:text-white"
                                                >
                                                    ดาวน์โหลดไฟล์ {index + 1}
                                                </a>
                                            )
                                        })}
                                    </div>
                                </div>
                            ) : null}
                        </div>
                    </section>
                </div>
            ) : null}
        </div>
    )
}
