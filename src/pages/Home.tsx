import { useEffect, useState } from 'react'
import session from '../../lib/session'
import { useInfo } from '../hooks/useInfo'
import type {
    ShippingReportPeriod,
    ShippingReportResult,
} from '../../worker/types/shipping-report'
import type {
    CashcounterAnalysisData,
    Result as CashcounterAnalysisResult,
} from '../../worker/types/mysave/cashcounter-analysis'
import type {
    PackageCountsData,
    Payload as PackageCountsPayload,
    Result as PackageCountsResult,
} from '../../worker/types/mysave/package-counts'

const order = new Map([
    ["THAIPOST", 0],
    ["FLASH", 1],
    ["KEX", 2],
])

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

function formatNumber(value: number): string {
    return value.toLocaleString('th-TH')
}

function formatCurrency(value: number): string {
    return `฿${value.toLocaleString('th-TH')}`
}

function formatCurrencyDecimal(value: number): string {
    return `฿${value.toLocaleString('th-TH', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`
}

function formatReportDate(date: string, period: ShippingReportPeriod): string {
    const parsedDate = new Date(`${date}T12:00:00+07:00`)
    return new Intl.DateTimeFormat('th-TH', {
        timeZone: 'Asia/Bangkok',
        ...(period === 'day'
            ? { day: 'numeric', month: 'long', year: 'numeric' }
            : { month: 'long', year: 'numeric' }),
    }).format(parsedDate)
}

function paymentLabel(type: 'CASH' | 'PROMPTPAY' | 'SPLIT'): string {
    switch (type) {
        case 'CASH':
            return 'เงินสด'
        case 'PROMPTPAY':
            return 'พร้อมเพย์'
        case 'SPLIT':
            return 'ชำระแบบผสม'
    }
}

function ReportSkeleton() {
    const lightSkeleton = 'bg-slate-200/80'
    const darkSkeleton = 'bg-white/15'
    const chartBars = [28, 54, 38, 72, 46, 84, 34, 62, 42, 76, 50, 66, 36, 58]

    return (
        <div role="status" aria-label="กำลังโหลดรายงาน" className="space-y-5">
            <section aria-hidden="true" className="grid gap-5 lg:grid-cols-2">
                {[true, false].map((dark) => {
                    const skeleton = dark ? darkSkeleton : lightSkeleton
                    return (
                        <article
                            key={dark ? 'today' : 'month'}
                            className={`rounded-3xl border p-6 sm:p-7 ${dark
                                ? 'border-transparent bg-[#183C43]'
                                : 'border-[#DCE9E7] bg-white'
                                }`}
                        >
                            <div className="flex items-start justify-between gap-4">
                                <div className="space-y-2">
                                    <span className={`block h-5 w-16 rounded motion-safe:animate-pulse motion-reduce:animate-none ${skeleton}`} />
                                    <span className={`block h-4 w-32 rounded motion-safe:animate-pulse motion-reduce:animate-none ${skeleton}`} />
                                </div>
                                <span className={`block h-7 w-32 rounded-full motion-safe:animate-pulse motion-reduce:animate-none ${skeleton}`} />
                            </div>
                            <span className={`mt-6 block h-18 w-40 rounded motion-safe:animate-pulse motion-reduce:animate-none ${skeleton}`} />
                            <div className={`mt-6 grid grid-cols-2 gap-4 border-t pt-4 ${dark ? 'border-white/15' : 'border-slate-100'
                                }`}>
                                {[0, 1].map((item) => (
                                    <div key={item} className="space-y-2">
                                        <span className={`block h-3 w-20 rounded motion-safe:animate-pulse motion-reduce:animate-none ${skeleton}`} />
                                        <span className={`block h-5 w-24 rounded motion-safe:animate-pulse motion-reduce:animate-none ${skeleton}`} />
                                    </div>
                                ))}
                            </div>
                            <span className={`mt-4 block h-3 w-44 rounded motion-safe:animate-pulse motion-reduce:animate-none ${skeleton}`} />
                        </article>
                    )
                })}
            </section>

            <div className="space-y-5">
                <div className="grid gap-5 lg:grid-cols-2">
                    <section
                        aria-hidden="true"
                        className="rounded-2xl border border-[#DCE9E7] bg-white p-5"
                    >
                        <h3 className="font-bold text-[#183C43]">จำนวนพัสดุแยกตามขนส่ง</h3>
                        <div className="mt-3 grid grid-cols-[1fr_auto_auto] gap-x-3 border-b border-slate-100 pb-2">
                            {[0, 1, 2].map((item) => (
                                <span
                                    key={item}
                                    className={`h-3 w-14 rounded motion-safe:animate-pulse motion-reduce:animate-none ${lightSkeleton}`}
                                />
                            ))}
                        </div>
                        <div className="divide-y divide-slate-100">
                            {[0, 1, 2].map((item) => (
                                <div
                                    key={item}
                                    className="grid grid-cols-[1fr_auto_auto] gap-x-3 py-3"
                                >
                                    <span className={`h-4 w-20 rounded motion-safe:animate-pulse motion-reduce:animate-none ${lightSkeleton}`} />
                                    <span className={`h-4 w-10 rounded motion-safe:animate-pulse motion-reduce:animate-none ${lightSkeleton}`} />
                                    <span className={`h-4 w-10 rounded motion-safe:animate-pulse motion-reduce:animate-none ${lightSkeleton}`} />
                                </div>
                            ))}
                        </div>
                    </section>

                    <section
                        aria-hidden="true"
                        className="rounded-2xl border border-[#DCE9E7] bg-white p-5"
                    >
                        <h3 className="font-bold text-[#183C43]">ช่องทางชำระเงินเดือนนี้</h3>
                        <div className="mt-4 space-y-4">
                            {[0, 1, 2].map((item) => (
                                <div key={item} className="flex justify-between gap-3">
                                    <span className={`h-4 w-28 rounded motion-safe:animate-pulse motion-reduce:animate-none ${lightSkeleton}`} />
                                    <span className={`h-4 w-20 rounded motion-safe:animate-pulse motion-reduce:animate-none ${lightSkeleton}`} />
                                </div>
                            ))}
                        </div>
                    </section>
                </div>

                <section
                    aria-hidden="true"
                    className="min-w-0 rounded-2xl border border-[#DCE9E7] bg-white p-5 sm:p-6"
                >
                    <div className="flex items-end justify-between gap-2">
                        <div className="space-y-2">
                            <span className={`block h-5 w-44 rounded motion-safe:animate-pulse motion-reduce:animate-none ${lightSkeleton}`} />
                            <span className={`block h-4 w-36 rounded motion-safe:animate-pulse motion-reduce:animate-none ${lightSkeleton}`} />
                        </div>
                        <span className={`h-4 w-24 rounded motion-safe:animate-pulse motion-reduce:animate-none ${lightSkeleton}`} />
                    </div>
                    <div className="mt-7 overflow-x-auto pb-1">
                        <div className="flex h-44 min-w-155 items-end gap-1 border-b border-slate-200">
                            {chartBars.map((height, index) => (
                                <div
                                    key={index}
                                    className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2"
                                >
                                    <span
                                        className={`block w-full max-w-5 rounded-t-sm motion-safe:animate-pulse motion-reduce:animate-none ${lightSkeleton}`}
                                        style={{ height: `${height}%` }}
                                    />
                                    <span className={`h-3 w-3 rounded motion-safe:animate-pulse motion-reduce:animate-none ${lightSkeleton}`} />
                                </div>
                            ))}
                        </div>
                    </div>
                </section>
            </div>
        </div>
    )
}

export default function HomePage() {
    const { info, loading: infoLoading, fetchInfo } = useInfo()
    const [refreshKey, setRefreshKey] = useState(0)
    const [reportState, setReportState] = useState<{
        requestKey: string
        report: NonNullable<ShippingReportResult['data']> | null
        error: string | null
    } | null>(null)
    const [mysaveState, setMysaveState] = useState<{
        requestKey: string
        data: CashcounterAnalysisData | null
        error: string | null
    } | null>(null)
    const [packageCountsState, setPackageCountsState] = useState<{
        requestKey: string
        data: PackageCountsData | null
        error: string | null
    } | null>(null)
    const requestKey = String(refreshKey)

    useEffect(() => {
        let current = true
        const client = new session.init()

        void (async () => {
            try {
                const result = await client.fetch<undefined, ShippingReportResult>(
                    'GET',
                    '/api/reports/shipping',
                )

                if (!current) return
                if (result.code !== 200 || !result.data) {
                    setReportState((prev) => ({
                        requestKey,
                        report: prev?.report ?? null,
                        error: result.msg || 'ไม่สามารถโหลดรายงานการจัดส่งได้',
                    }))
                    return
                }

                setReportState({ requestKey, report: result.data, error: null })
            } catch (error) {
                if (!current) return
                setReportState((prev) => ({
                    requestKey,
                    report: prev?.report ?? null,
                    error:
                        error instanceof Error
                            ? error.message
                            : 'ไม่สามารถโหลดรายงานการจัดส่งได้',
                }))
            }
        })()

        void (async () => {
            try {
                const result = await client.fetch<undefined, CashcounterAnalysisResult>(
                    'GET',
                    '/api/mysave/cashcounter-analysis',
                )

                if (!current) return
                if (result.code !== 200 || !result.data) {
                    setMysaveState((prev) => ({
                        requestKey,
                        data: prev?.data ?? null,
                        error: result.msg || 'ไม่สามารถโหลดข้อมูลวิเคราะห์จาก Mysave ได้',
                    }))
                    return
                }

                setMysaveState({ requestKey, data: result.data, error: null })
            } catch (error) {
                if (!current) return
                setMysaveState((prev) => ({
                    requestKey,
                    data: prev?.data ?? null,
                    error:
                        error instanceof Error
                            ? error.message
                            : 'ไม่สามารถโหลดข้อมูลวิเคราะห์จาก Mysave ได้',
                }))
            }
        })()

        void (async () => {
            try {
                const today = getBangkokDateInput(new Date())
                const startDate = shiftDate(today, -29)
                const result = await client.fetch<PackageCountsPayload, PackageCountsResult>(
                    'POST',
                    '/api/mysave/package-counts',
                    {
                        startTime: `${startDate} 00:00:00`,
                        endTime: `${today} 23:59:59`,
                        pkgStatus: '12',
                    },
                )

                if (!current) return
                if (result.code !== 200 || !result.data) {
                    setPackageCountsState((prev) => ({
                        requestKey,
                        data: prev?.data ?? null,
                        error: result.msg || 'ไม่สามารถโหลดจำนวนพัสดุคงร้านได้',
                    }))
                    return
                }

                setPackageCountsState({ requestKey, data: result.data, error: null })
            } catch (error) {
                if (!current) return
                setPackageCountsState((prev) => ({
                    requestKey,
                    data: prev?.data ?? null,
                    error:
                        error instanceof Error
                            ? error.message
                            : 'ไม่สามารถโหลดจำนวนพัสดุคงร้านได้',
                }))
            }
        })()

        return () => {
            current = false
        }
    }, [refreshKey, requestKey])

    const reportLoading = reportState?.requestKey !== requestKey
    const report = reportState?.report ?? null
    const reportError =
        reportState?.requestKey === requestKey ? reportState.error : null
    const mysaveLoading = mysaveState?.requestKey !== requestKey
    const mysaveData = mysaveState?.data ?? null
    const mysaveError =
        mysaveState?.requestKey === requestKey ? mysaveState.error : null
    const packageCountsLoading = packageCountsState?.requestKey !== requestKey
    const packageCountsData = packageCountsState?.data ?? null
    const packageCountsError =
        packageCountsState?.requestKey === requestKey ? packageCountsState.error : null
    const packageCountsTotal = packageCountsData
        ? packageCountsData.THAIPOST +
          packageCountsData.FLASH +
          packageCountsData.KERRY +
          packageCountsData.MYSAVEFRUIT
        : 0
    const mysaveMaxParcels = Math.max(
        ...(mysaveData?.pkgAnalysisVO.map((point) => point.totalPkg) ?? [0]),
        1,
    )
    const mysaveTodayByCarrier = new Map(
        (mysaveData?.columnarVO ?? []).map((item) => [item.expressCode, item.totalPkgNum]),
    )
    const dailyCarrierTotals = new Map(
        report?.today.carrierSummary.map(({ carrier, quantity }) => [carrier, quantity]) ?? [],
    )

    function refreshDashboard() {
        setRefreshKey((current) => current + 1)
        void fetchInfo(true)
    }

    return (
        <div className="mx-auto max-w-7xl space-y-6">
            <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                    <p className="text-sm font-medium text-[#168579]">ภาพรวมร้านค้า</p>
                    <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#183C43]">
                        {info?.agentName || info?.customerName || 'รายงานการจัดส่ง'}
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">
                        {info?.agentCode ? `รหัสร้านค้า ${info.agentCode}` : 'ติดตามยอดจัดส่งและยอดขายจากบิล'}
                    </p>
                </div>
                <button
                    type="button"
                    onClick={refreshDashboard}
                    disabled={reportLoading || infoLoading}
                    className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 self-start rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:border-[#9BCBC3] hover:text-[#126E65] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#168579] disabled:cursor-not-allowed disabled:opacity-60 sm:self-auto"
                >
                    <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        className={`size-4 ${reportLoading ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                    >
                        <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M20 7v5h-5M4 17v-5h5m-4.1-3a8 8 0 0 1 13.2-2L20 12M4 12l1.9 5a8 8 0 0 0 13.2-2"
                        />
                    </svg>
                    รีเฟรชข้อมูล
                </button>
            </section>

            {reportError ? (
                <section
                    role="alert"
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 sm:flex-row sm:items-center"
                >
                    <div>
                        <h3 className="font-semibold text-rose-900">โหลดรายงานไม่สำเร็จ</h3>
                        <p className="mt-1 text-sm text-rose-800">{reportError}</p>
                    </div>
                    <button
                        type="button"
                        onClick={() => setRefreshKey((current) => current + 1)}
                        className="min-h-10 cursor-pointer self-start rounded-lg bg-rose-800 px-4 text-sm font-semibold text-white transition hover:bg-rose-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-800 sm:self-auto"
                    >
                        ลองอีกครั้ง
                    </button>
                </section>
            ) : null}

            {reportLoading && !report ? (
                <ReportSkeleton />
            ) : report ? (
                <div className={`space-y-6 transition-opacity ${reportLoading ? 'pointer-events-none opacity-60' : ''}`}>
                    <section
                        aria-label="สรุปวันนี้และเดือนนี้"
                        className="grid gap-5 lg:grid-cols-2"
                    >
                        {[
                            {
                                report: report.today,
                                title: 'วันนี้',
                                comparisonTitle: 'เทียบกับวันก่อน',
                                period: 'day' as const,
                                dark: true,
                                heroValue: mysaveData
                                    ? formatNumber(mysaveData.todayTotalPkg)
                                    : mysaveLoading
                                        ? '...'
                                        : '-',
                                unbilledCount: mysaveData
                                    ? Math.max(0, mysaveData.todayTotalPkg - report.today.summary.parcels)
                                    : null,
                            },
                            {
                                report: report.month,
                                title: 'เดือนนี้',
                                comparisonTitle: 'เทียบเดือนก่อน',
                                period: 'month' as const,
                                dark: false,
                                heroValue: mysaveData
                                    ? formatNumber(mysaveData.monthTotalPkg)
                                    : mysaveLoading
                                        ? '...'
                                        : '-',
                                unbilledCount: mysaveData
                                    ? Math.max(0, mysaveData.monthTotalPkg - report.month.summary.parcels)
                                    : null,
                            },
                        ].map((item) => {
                            const change = item.report.comparison.parcelsPercent
                            return (
                                <article
                                    key={item.period}
                                    aria-labelledby={`report-${item.period}-heading`}
                                    className={`rounded-3xl p-6 sm:p-7 ${item.dark
                                        ? 'bg-[#183C43] text-white'
                                        : 'border border-[#DCE9E7] bg-white text-[#183C43]'
                                        }`}
                                >
                                    <div className="flex items-start justify-between gap-4">
                                        <div>
                                            <h3
                                                id={`report-${item.period}-heading`}
                                                className={`text-lg font-bold ${item.dark ? 'text-[#9EDBD1]' : 'text-[#168579]'
                                                    }`}
                                            >
                                                {item.title}
                                            </h3>
                                            <p className={`mt-1 text-sm ${item.dark ? 'text-white/65' : 'text-slate-500'}`}>
                                                {formatReportDate(item.report.startDate, item.period)}
                                            </p>
                                        </div>
                                        <span className={`rounded-full px-3 py-1 text-xs font-medium ${item.dark
                                            ? 'bg-white/10 text-white/75'
                                            : 'bg-[#F0F6F5] text-[#52716D]'
                                            }`}>
                                            Mysave Express
                                        </span>
                                    </div>
                                    <div className="mt-6 flex flex-wrap items-baseline justify-between gap-3">
                                        <div className="flex items-baseline gap-3">
                                            <span className="text-6xl font-bold leading-none tracking-tight tabular-nums sm:text-7xl">
                                                {item.heroValue}
                                            </span>
                                            <span className={`text-lg font-medium ${item.dark ? 'text-white/70' : 'text-slate-500'}`}>
                                                ชิ้น
                                            </span>
                                        </div>
                                        {item.unbilledCount !== null ? (
                                            <span
                                                className={`rounded-full px-3 py-1 text-xs font-semibold tabular-nums ${item.unbilledCount > 0
                                                    ? item.dark
                                                        ? 'bg-amber-400/20 text-amber-200'
                                                        : 'bg-amber-50 text-amber-700'
                                                    : item.dark
                                                        ? 'bg-white/10 text-white/70'
                                                        : 'bg-slate-100 text-slate-500'
                                                    }`}
                                            >
                                                ยังไม่ออกบิล {formatNumber(item.unbilledCount)} ชิ้น
                                            </span>
                                        ) : null}
                                    </div>
                                    <div className={`mt-6 grid grid-cols-3 gap-3 border-t pt-4 ${item.dark ? 'border-white/15' : 'border-slate-100'
                                        }`}>
                                        <div>
                                            <p className={`text-xs ${item.dark ? 'text-white/60' : 'text-slate-500'}`}>
                                                พัสดุจากบิล
                                            </p>
                                            <p className="mt-1 font-bold tabular-nums">
                                                {formatNumber(item.report.summary.parcels)}
                                            </p>
                                        </div>
                                        <div>
                                            <p className={`text-xs ${item.dark ? 'text-white/60' : 'text-slate-500'}`}>
                                                ยอดขายจากบิล
                                            </p>
                                            <p className="mt-1 font-bold tabular-nums">
                                                {formatCurrency(item.report.summary.revenue)}
                                            </p>
                                        </div>
                                        <div>
                                            <p className={`text-xs ${item.dark ? 'text-white/60' : 'text-slate-500'}`}>
                                                จำนวนบิล
                                            </p>
                                            <p className="mt-1 font-bold tabular-nums">
                                                {formatNumber(item.report.summary.receipts)}
                                            </p>
                                        </div>
                                    </div>
                                    <p className={`mt-4 text-xs ${item.dark ? 'text-white/65' : 'text-slate-500'}`}>
                                        {item.comparisonTitle} ({formatNumber(item.report.previous.parcels)} ชิ้น):{' '}
                                        {change === null ? (
                                            <span>ยังไม่มีข้อมูลช่วงก่อนหน้า</span>
                                        ) : (
                                            <span
                                                className={`font-semibold ${item.dark
                                                    ? change >= 0
                                                        ? 'text-[#9EDBD1]'
                                                        : 'text-[#FFC6A7]'
                                                    : change >= 0
                                                        ? 'text-[#168579]'
                                                        : 'text-rose-700'
                                                    }`}
                                            >
                                                {change >= 0 ? '+' : ''}
                                                {change.toLocaleString('th-TH')}%
                                            </span>
                                        )}
                                    </p>
                                </article>
                            )
                        })}
                    </section>

                    <div className="space-y-5">
                        <div className="grid gap-5 lg:grid-cols-3">
                            <section className="rounded-2xl border border-[#DCE9E7] bg-white p-5">
                                <div className="flex items-start justify-between gap-3">
                                    <div>
                                        <h3 className="font-bold text-[#183C43]">พัสดุคงร้าน (รอบวันถัดไป)</h3>
                                        <p className="mt-0.5 text-xs text-slate-500">
                                            สาขารับพัสดุแล้ว รอคูเรียร์เข้ารับ
                                        </p>
                                    </div>
                                    <span className="rounded-full bg-[#E5F3F0] px-2.5 py-1 text-xs font-bold tabular-nums text-[#126E65]">
                                        {packageCountsData
                                            ? `${formatNumber(packageCountsTotal)} ชิ้น`
                                            : packageCountsLoading
                                                ? '...'
                                                : '-'}
                                    </span>
                                </div>
                                {packageCountsError ? (
                                    <p role="alert" className="mt-4 text-sm text-rose-700">
                                        {packageCountsError}
                                    </p>
                                ) : packageCountsLoading && !packageCountsData ? (
                                    <div className="mt-4 space-y-2.5">
                                        {[0, 1, 2].map((item) => (
                                            <div
                                                key={item}
                                                className="h-7 rounded-lg bg-slate-100 motion-safe:animate-pulse motion-reduce:animate-none"
                                            />
                                        ))}
                                    </div>
                                ) : (
                                    <ul className={`mt-3 divide-y divide-slate-100 transition-opacity ${packageCountsLoading ? 'opacity-60' : ''}`}>
                                        {[
                                            { label: 'THAIPOST', value: packageCountsData?.THAIPOST ?? 0 },
                                            { label: 'FLASH', value: packageCountsData?.FLASH ?? 0 },
                                            { label: 'KEX', value: packageCountsData?.KERRY ?? 0 },
                                            ...(packageCountsData?.MYSAVEFRUIT
                                                ? [{ label: 'MYSAVEFRUIT', value: packageCountsData.MYSAVEFRUIT }]
                                                : []),
                                        ].map((item) => (
                                            <li
                                                key={item.label}
                                                className="flex items-center justify-between gap-3 py-2.5 text-sm"
                                            >
                                                <span className="font-semibold text-slate-700">{item.label}</span>
                                                <span className="font-bold tabular-nums text-[#168579]">
                                                    {formatNumber(item.value)} ชิ้น
                                                </span>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </section>
                            <section className="rounded-2xl border border-[#DCE9E7] bg-white p-5">
                                <h3 className="font-bold text-[#183C43]">จำนวนพัสดุแยกตามขนส่ง</h3>
                                <div className="mt-3 grid grid-cols-[1fr_auto_auto_auto] gap-x-3 border-b border-slate-100 pb-2 text-xs font-medium text-slate-500">
                                    <span>บริษัทขนส่ง</span>
                                    <span className="text-right">วันนี้</span>
                                    <span className="text-right">Mysave</span>
                                    <span className="text-right">เดือนนี้</span>
                                </div>
                                <ul className="divide-y divide-slate-100">
                                    {report.month.carrierSummary.sort((a, b) => (order.get(a.carrier) ?? Infinity) - (order.get(b.carrier) ?? Infinity)).map((carrier) => {
                                        const mysaveKey = carrier.carrier === 'KEX' ? 'KERRY' : carrier.carrier
                                        const mysaveQty = mysaveTodayByCarrier.get(mysaveKey) ?? 0
                                        return (
                                            <li
                                                key={carrier.carrier}
                                                className="grid grid-cols-[1fr_auto_auto_auto] gap-x-3 py-2.5 text-sm"
                                            >
                                                <span className="font-semibold text-slate-700">
                                                    {carrier.carrier}
                                                </span>
                                                <span className="min-w-12 text-right font-medium tabular-nums text-slate-700">
                                                    {formatNumber(dailyCarrierTotals.get(carrier.carrier) ?? 0)}
                                                </span>
                                                <span className="min-w-12 text-right font-medium tabular-nums text-[#126E65]">
                                                    {mysaveData ? formatNumber(mysaveQty) : '-'}
                                                </span>
                                                <span className="min-w-12 text-right font-semibold tabular-nums text-[#168579]">
                                                    {formatNumber(carrier.quantity)}
                                                </span>
                                            </li>
                                        )
                                    })}
                                </ul>
                            </section>
                            <section className="rounded-2xl border border-[#DCE9E7] bg-white p-5">
                                <h3 className="font-bold text-[#183C43]">ช่องทางชำระเงินเดือนนี้</h3>
                                <ul className="mt-3 space-y-2.5">
                                    {report.month.paymentMix.length ? (
                                        report.month.paymentMix.map((payment) => (
                                            <li
                                                key={payment.type}
                                                className="flex items-center justify-between gap-3 text-sm"
                                            >
                                                <span className="text-slate-600">
                                                    {paymentLabel(payment.type)}
                                                    <span className="ml-1 text-slate-400">
                                                        {formatNumber(payment.receipts)} บิล
                                                    </span>
                                                </span>
                                                <span className="font-semibold tabular-nums text-slate-800">
                                                    {formatCurrency(payment.revenue)}
                                                </span>
                                            </li>
                                        ))
                                    ) : (
                                        <li className="py-2 text-sm text-slate-500">ยังไม่มีรายการชำระเงิน</li>
                                    )}
                                </ul>
                            </section>
                        </div>
                        <section className="min-w-0 rounded-2xl border border-[#DCE9E7] bg-white p-5 sm:p-6">
                            <div className="flex flex-wrap items-end justify-between gap-2">
                                <div>
                                    <h3 className="text-lg font-bold text-[#183C43]">กราฟพัสดุเดือนนี้ (Mysave)</h3>
                                    <p className="mt-1 text-sm text-slate-500">
                                        จำนวนพัสดุแยกตามวัน
                                    </p>
                                </div>
                                <span className="text-xs font-medium text-slate-500">
                                    {mysaveData
                                        ? `รวม ${formatNumber(mysaveData.monthTotalPkg)} ชิ้น`
                                        : mysaveLoading
                                            ? 'กำลังโหลด...'
                                            : '-'}
                                </span>
                            </div>
                            {mysaveError ? (
                                <p role="alert" className="mt-4 text-sm text-rose-700">
                                    {mysaveError}
                                </p>
                            ) : mysaveLoading && !mysaveData ? (
                                <div className="mt-7 h-44 w-full rounded-xl bg-slate-100 motion-safe:animate-pulse motion-reduce:animate-none" />
                            ) : mysaveData?.pkgAnalysisVO.length ? (
                                <div className={`mt-7 overflow-x-auto pb-1 transition-opacity ${mysaveLoading ? 'pointer-events-none opacity-60' : ''}`}>
                                    <div className="flex h-44 min-w-155 items-end gap-1 border-b border-slate-200">
                                        {mysaveData.pkgAnalysisVO.map((point) => {
                                            const height = point.totalPkg
                                                ? Math.max((point.totalPkg / mysaveMaxParcels) * 100, 5)
                                                : 2
                                            return (
                                                <div
                                                    key={point.renateTime}
                                                    title={`วันที่ ${point.renateTime} · ${formatNumber(point.totalPkg)} ชิ้น · Rebate ${formatCurrencyDecimal(point.rebateFee)}`}
                                                    className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2"
                                                >
                                                    <div
                                                        className={`w-full max-w-5 rounded-t-sm transition-colors group-hover:bg-[#168579] ${point.totalPkg ? 'bg-[#44A99C]' : 'bg-[#E7EFEE]'
                                                            }`}
                                                        style={{ height: `${height}%` }}
                                                        aria-hidden="true"
                                                    />
                                                    <span className="h-4 text-[10px] tabular-nums text-slate-400">
                                                        {point.renateTime}
                                                    </span>
                                                </div>
                                            )
                                        })}
                                    </div>
                                </div>
                            ) : (
                                <p className="mt-4 text-sm text-slate-500">ยังไม่มีข้อมูลพัสดุรายวันในเดือนนี้</p>
                            )}
                        </section>
                    </div>
                </div>
            ) : null}

        </div>
    )
}
