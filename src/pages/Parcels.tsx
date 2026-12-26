import { useEffect, useRef, useState, type SubmitEvent, type ReactNode } from 'react'
import session from '../../lib/session'
import { useInfo } from '../hooks/useInfo'
import type {
    Payload as MySavePackageListPayload,
    Result as PackageListResult,
} from '../../worker/types/mysave/package-list'
import {
    PACKAGE_CANCEL_REASONS,
    type CancelReason,
    type Payload as PackageCancelPayload,
    type Result as PackageCancelResult,
} from '../../worker/types/mysave/package-cancel'
import type {
    Payload as PrintLabelPayload,
    Result as PrintLabelResult,
} from '../../worker/types/mysave/print-label'
import type {
    Payload as PrintReceiptPayload,
    Result as PrintReceiptResult,
} from '../../worker/types/mysave/print-receipt'

type PackageListPayload = Omit<MySavePackageListPayload, 'agentId'>

type ParcelFilters = {
    startDate: string
    startTime: string
    endDate: string
    endTime: string
    expressPkgNum: string
    senderPhone: string
    senderName: string
    receiverName: string
    receiverPhone: string
    expressCode: string
    pkgStatus: string
    pageSize: number
}

type DateRangeValue = Pick<ParcelFilters, 'startDate' | 'startTime' | 'endDate' | 'endTime'>
type ParcelPage = PackageListResult['data']
type ParcelRecord = ParcelPage['records'][number]

const PAGE_SIZES = [10, 30, 50, 80, 100]
const STATUS_OPTIONS = [
    { value: '11', label: 'รอพิมพ์' },
    { value: '12', label: 'สาขารับพัสดุแล้ว' },
    { value: '0', label: 'รอจัดสรร (เรียกเข้ารับแล้ว)' },
    { value: '1', label: 'ขนส่งเข้ารับแล้ว' },
    { value: '2', label: 'ระหว่างขนส่ง' },
    { value: '5', label: 'เซ็นรับแล้ว' },
    { value: '7', label: 'ตีกลับแล้ว' },
    { value: '8', label: 'ปิดงานผิดปกติ' },
    { value: '9', label: 'เรียกคืนแล้ว' },
]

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

function createDefaultFilters(): ParcelFilters {
    const today = getBangkokDateInput(new Date())
    return {
        startDate: shiftDate(today, -29),
        startTime: '00:00',
        endDate: today,
        endTime: '23:59',
        expressPkgNum: '',
        senderPhone: '',
        senderName: '',
        receiverName: '',
        receiverPhone: '',
        expressCode: '',
        pkgStatus: '',
        pageSize: 10,
    }
}

function formatNumber(value: number): string {
    return value.toLocaleString('th-TH')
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
        hour12: false,
    }).format(date)
}

function formatFee(value: string | number | null | undefined): string {
    if (value === null || value === undefined || value === '') return '—'
    const amount = Number(value)
    return Number.isFinite(amount)
        ? `฿${amount.toLocaleString('th-TH', { maximumFractionDigits: 2 })}`
        : '—'
}

function getParcelAddress(
    address: string | null | undefined,
    parts: Array<string | null | undefined>,
): string {
    return address?.trim() || parts.filter((part) => part?.trim()).join(' ')
}

function getParcelDimensions(parcel: ParcelRecord): string {
    const dimensions = [
        parcel.pkgLenght ? `ยาว ${parcel.pkgLenght}` : '',
        parcel.pkgWidth ? `กว้าง ${parcel.pkgWidth}` : '',
        parcel.pkgHeight ? `สูง ${parcel.pkgHeight}` : '',
    ].filter(Boolean)
    return dimensions.length ? `${dimensions.join(' × ')} ซม.` : ''
}

function getTrackingNumber(parcel: ParcelRecord): string {
    return parcel.expressPkgNum || parcel.shippingNumber || ''
}

function hasPrintableLabel(parcel: ParcelRecord): boolean {
    return typeof parcel.carRow === 'string' && parcel.carRow.trim().length > 0
}

function hasPrintableReceipt(parcel: ParcelRecord): boolean {
    return typeof parcel.batchNum === 'string' && parcel.batchNum.trim().length > 0
}

function getParcelFileUrl(path: string | null | undefined): string | null {
    if (!path?.trim()) return null

    try {
        const url = new URL(path, 'https://api.mysave.co')
        return ['https:', 'http:'].includes(url.protocol) ? url.toString() : null
    } catch {
        return null
    }
}

function getStatusLabel(status: number): string {
    return STATUS_OPTIONS.find((option) => option.value === String(status))?.label
        ?? `สถานะ ${status}`
}

const STATUS_STYLES: Record<number, string> = {
    11: 'bg-slate-100 text-slate-700', // รอพิมพ์
    12: 'bg-teal-50 text-teal-700', // สาขารับพัสดุแล้ว
    0: 'bg-amber-50 text-amber-800', // รอจัดสรร (เรียกเข้ารับแล้ว)
    1: 'bg-indigo-50 text-indigo-700', // ขนส่งเข้ารับแล้ว
    2: 'bg-sky-50 text-sky-700', // ระหว่างขนส่ง
    5: 'bg-emerald-50 text-emerald-700', // เซ็นรับแล้ว
    7: 'bg-orange-50 text-orange-700', // ตีกลับแล้ว
    8: 'bg-rose-50 text-rose-700', // ปิดงานผิดปกติ
    9: 'bg-purple-50 text-purple-700', // เรียกคืนแล้ว
}

function getStatusStyle(status: number): string {
    return STATUS_STYLES[status] ?? 'bg-slate-100 text-slate-600'
}

function startOfMonth(date: string): string {
    return `${date.slice(0, 7)}-01`
}

function shiftMonth(date: string, amount: number): string {
    const [year, month] = date.split('-').map(Number)
    return new Date(Date.UTC(year, month - 1 + amount, 1)).toISOString().slice(0, 10)
}

function getCalendarDays(month: string): string[] {
    const [year, monthNumber] = month.split('-').map(Number)
    const first = new Date(Date.UTC(year, monthNumber - 1, 1))
    const firstVisible = new Date(first)
    firstVisible.setUTCDate(1 - first.getUTCDay())
    return Array.from({ length: 42 }, (_, index) => {
        const date = new Date(firstVisible)
        date.setUTCDate(firstVisible.getUTCDate() + index)
        return date.toISOString().slice(0, 10)
    })
}

function formatMonthLabel(date: string): string {
    return new Intl.DateTimeFormat('th-TH', {
        timeZone: 'Asia/Bangkok',
        month: 'long',
        year: 'numeric',
    }).format(new Date(`${date}T12:00:00+07:00`))
}

function formatRangeDate(date: string): string {
    const [year, month, day] = date.split('-')
    return `${day}/${month}/${year}`
}

const HOURS = Array.from({ length: 24 }, (_, index) => String(index).padStart(2, '0'))
const MINUTES = Array.from({ length: 60 }, (_, index) => String(index).padStart(2, '0'))

function Time24Input({
    label,
    value,
    onChange,
}: {
    label: string
    value: string
    onChange: (value: string) => void
}) {
    const [rawHour = '00', rawMinute = '00'] = value.split(':')
    const hour = HOURS.includes(rawHour) ? rawHour : '00'
    const minute = MINUTES.includes(rawMinute) ? rawMinute : '00'

    return (
        <div
            role="group"
            aria-label={label}
            className="flex h-9 shrink-0 items-center rounded-lg border border-slate-200 bg-white px-1.5 text-xs text-slate-700 focus-within:border-[#168579]"
        >
            <select
                aria-label={`${label} (ชั่วโมง)`}
                value={hour}
                onChange={(event) => onChange(`${event.target.value}:${minute}`)}
                className="cursor-pointer appearance-none bg-transparent px-1 py-1 text-center font-medium tabular-nums outline-hidden"
            >
                {HOURS.map((h) => (
                    <option key={h} value={h}>
                        {h}
                    </option>
                ))}
            </select>
            <span className="select-none text-slate-400" aria-hidden="true">:</span>
            <select
                aria-label={`${label} (นาที)`}
                value={minute}
                onChange={(event) => onChange(`${hour}:${event.target.value}`)}
                className="cursor-pointer appearance-none bg-transparent px-1 py-1 text-center font-medium tabular-nums outline-hidden"
            >
                {MINUTES.map((m) => (
                    <option key={m} value={m}>
                        {m}
                    </option>
                ))}
            </select>
            <span className="select-none ps-0.5 text-[11px] text-slate-400" aria-hidden="true">น.</span>
        </div>
    )
}

function DateRangePicker({
    value,
    onChange,
}: {
    value: DateRangeValue
    onChange: (value: DateRangeValue) => void
}) {
    const [open, setOpen] = useState(false)
    const [selectingEnd, setSelectingEnd] = useState(false)
    const [calendarMonth, setCalendarMonth] = useState(() => startOfMonth(value.startDate))
    const pickerRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        if (!open) return
        function handlePointerDown(event: PointerEvent) {
            if (event.target instanceof Node && !pickerRef.current?.contains(event.target)) {
                setOpen(false)
            }
        }
        function handleKeyDown(event: KeyboardEvent) {
            if (event.key === 'Escape') setOpen(false)
        }
        document.addEventListener('pointerdown', handlePointerDown)
        document.addEventListener('keydown', handleKeyDown)
        return () => {
            document.removeEventListener('pointerdown', handlePointerDown)
            document.removeEventListener('keydown', handleKeyDown)
        }
    }, [open])

    function togglePicker() {
        if (!open) {
            setCalendarMonth(startOfMonth(value.startDate))
            setSelectingEnd(false)
        }
        setOpen((current) => !current)
    }

    function selectDate(date: string) {
        if (!selectingEnd || date < value.startDate) {
            onChange({ ...value, startDate: date, endDate: date })
            setSelectingEnd(true)
            return
        }
        onChange({ ...value, endDate: date })
        setSelectingEnd(false)
    }

    function renderMonth(month: string, side: 'start' | 'end') {
        const days = getCalendarDays(month)
        return (
            <div key={month} className="min-w-0">
                <div className="mb-2 flex h-8 items-center justify-between">
                    {side === 'start' ? (
                        <button
                            type="button"
                            aria-label="เดือนก่อนหน้า"
                            onClick={() => setCalendarMonth((current) => shiftMonth(current, -1))}
                            className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                        >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-4" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" d="m15 18-6-6 6-6" />
                            </svg>
                        </button>
                    ) : <span className="size-8" />}
                    <h4 className="text-sm font-semibold text-slate-700">{formatMonthLabel(month)}</h4>
                    {side === 'end' ? (
                        <button
                            type="button"
                            aria-label="เดือนถัดไป"
                            onClick={() => setCalendarMonth((current) => shiftMonth(current, 1))}
                            className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                        >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-4" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" d="m9 18 6-6-6-6" />
                            </svg>
                        </button>
                    ) : <span className="size-8" />}
                </div>
                <div className="grid grid-cols-7 text-center text-[10px] font-medium text-slate-400">
                    {['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'].map((weekday) => (
                        <span key={weekday} className="py-1">{weekday}</span>
                    ))}
                </div>
                <div className="grid grid-cols-7 gap-y-1">
                    {days.map((date) => {
                        const selected = date === value.startDate || date === value.endDate
                        const inRange = date > value.startDate && date < value.endDate
                        const outsideMonth = date.slice(0, 7) !== month.slice(0, 7)
                        return (
                            <button
                                key={date}
                                type="button"
                                aria-label={date}
                                aria-pressed={selected}
                                onClick={() => selectDate(date)}
                                className={`mx-auto flex size-8 cursor-pointer items-center justify-center rounded-full text-xs tabular-nums transition ${selected
                                    ? 'bg-[#168579] font-semibold text-white'
                                    : inRange
                                        ? 'bg-[#E5F3F0] text-[#126E65]'
                                        : outsideMonth
                                            ? 'text-slate-300 hover:bg-slate-100'
                                            : 'text-slate-700 hover:bg-slate-100'
                                    }`}
                            >
                                {Number(date.slice(-2))}
                            </button>
                        )
                    })}
                </div>
            </div>
        )
    }

    const secondMonth = shiftMonth(calendarMonth, 1)

    return (
        <div ref={pickerRef} className="relative min-w-0">
            <span className="text-xs font-semibold text-slate-600">วันที่และเวลา</span>
            <button
                type="button"
                aria-haspopup="dialog"
                aria-expanded={open}
                onClick={togglePicker}
                className="mt-1.5 cursor-pointer flex h-10 w-full min-w-0 items-center gap-2 rounded-lg border border-slate-200 bg-white ps-3 pe-4 text-left text-sm text-slate-700 outline-hidden transition hover:border-[#9BCBC3] focus:border-[#168579] focus:ring-3 focus:ring-[#168579]/15"
            >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-4 shrink-0 text-[#168579]" aria-hidden="true">
                    <rect x="3" y="5" width="18" height="16" rx="2" />
                    <path strokeLinecap="round" d="M16 3v4M8 3v4M3 10h18" />
                </svg>
                <span className="min-w-0 flex-1 truncate tabular-nums">
                    {formatRangeDate(value.startDate)} {value.startTime} – {formatRangeDate(value.endDate)} {value.endTime}
                </span>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={`size-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="m6 9 6 6 6-6" />
                </svg>
            </button>
            {open ? (
                <div
                    role="dialog"
                    aria-label="เลือกช่วงวันที่และเวลา"
                    className="absolute left-0 top-full z-30 mt-2 max-h-[calc(100dvh-8rem)] w-[min(42rem,calc(100vw-2rem))] overflow-y-auto rounded-xl border border-slate-200 bg-white p-3 shadow-xl sm:p-4"
                >
                    <div className="grid gap-2 border-b border-slate-100 pb-3 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
                        <div className="flex min-w-0 gap-2">
                            <button
                                type="button"
                                aria-label="วันที่เริ่มต้น"
                                onClick={() => {
                                    setSelectingEnd(false)
                                    setCalendarMonth(startOfMonth(value.startDate))
                                }}
                                className={`flex h-9 min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-left text-xs tabular-nums transition ${!selectingEnd
                                    ? 'border-[#168579] bg-[#F0F8F6] font-semibold text-[#183C43]'
                                    : 'border-slate-200 bg-white text-slate-700 hover:border-[#9BCBC3]'
                                    }`}
                            >
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-3.5 shrink-0 text-[#168579]" aria-hidden="true">
                                    <rect x="3" y="5" width="18" height="16" rx="2" />
                                    <path strokeLinecap="round" d="M16 3v4M8 3v4M3 10h18" />
                                </svg>
                                <span className="truncate">{formatRangeDate(value.startDate)}</span>
                            </button>
                            <Time24Input
                                label="เวลาเริ่มต้น"
                                value={value.startTime}
                                onChange={(startTime) => onChange({ ...value, startTime })}
                            />
                        </div>
                        <span className="hidden text-center text-xs text-slate-400 sm:block">ถึง</span>
                        <div className="flex min-w-0 gap-2">
                            <button
                                type="button"
                                aria-label="วันที่สิ้นสุด"
                                onClick={() => {
                                    setSelectingEnd(true)
                                    setCalendarMonth(startOfMonth(value.endDate))
                                }}
                                className={`flex h-9 min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-left text-xs tabular-nums transition ${selectingEnd
                                    ? 'border-[#168579] bg-[#F0F8F6] font-semibold text-[#183C43]'
                                    : 'border-slate-200 bg-white text-slate-700 hover:border-[#9BCBC3]'
                                    }`}
                            >
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-3.5 shrink-0 text-[#168579]" aria-hidden="true">
                                    <rect x="3" y="5" width="18" height="16" rx="2" />
                                    <path strokeLinecap="round" d="M16 3v4M8 3v4M3 10h18" />
                                </svg>
                                <span className="truncate">{formatRangeDate(value.endDate)}</span>
                            </button>
                            <Time24Input
                                label="เวลาสิ้นสุด"
                                value={value.endTime}
                                onChange={(endTime) => onChange({ ...value, endTime })}
                            />
                        </div>
                    </div>
                    <div className="grid gap-3 py-3 sm:grid-cols-2 sm:gap-4">
                        {renderMonth(calendarMonth, 'start')}
                        {renderMonth(secondMonth, 'end')}
                    </div>
                    <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                        <span className="text-xs text-slate-500">
                            {selectingEnd ? 'เลือกวันสิ้นสุด' : 'เลือกวันเริ่มต้น'}
                        </span>
                        <button
                            type="button"
                            onClick={() => setOpen(false)}
                            className="h-9 cursor-pointer rounded-lg bg-[#183C43] px-4 text-sm font-semibold text-white transition hover:bg-[#126E65]"
                        >
                            ตกลง
                        </button>
                    </div>
                </div>
            ) : null}
        </div>
    )
}

function SelectChevron() {
    return (
        <span
            className="pointer-events-none absolute inset-y-0 inset-e-0 flex items-center pe-3 text-slate-400"
            aria-hidden="true"
        >
            <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                className="size-4"
            >
                <path strokeLinecap="round" strokeLinejoin="round" d="m6 9 6 6 6-6" />
            </svg>
        </span>
    )
}

function ActionIcon({
    label,
    children,
    disabled = false,
    onClick,
    href,
}: {
    label: string
    children: ReactNode
    disabled?: boolean
    onClick?: () => void
    href?: string | null
}) {
    const className =
        'inline-flex size-9 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:border-[#9BCBC3] hover:bg-[#F4F8F7] hover:text-[#126E65] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#168579] disabled:cursor-not-allowed disabled:opacity-40'

    if (href) {
        return (
            <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={label}
                title={label}
                className={className}
            >
                {children}
            </a>
        )
    }

    return (
        <button
            type="button"
            aria-label={label}
            title={label}
            disabled={disabled}
            onClick={onClick}
            className={className}
        >
            {children}
        </button>
    )
}

function ParcelActions({
    parcel,
    printingType,
    onPrintLabel,
    onPrintReceipt,
    onDetails,
    onCancel,
}: {
    parcel: ParcelRecord
    printingType: 'label' | 'receipt' | null
    onPrintLabel: () => void
    onPrintReceipt: () => void
    onDetails: () => void
    onCancel: () => void
}) {
    const canPrintLabel = hasPrintableLabel(parcel) || Boolean(getParcelFileUrl(parcel.pkgPath))
    const canPrintReceipt = hasPrintableReceipt(parcel) || Boolean(getParcelFileUrl(parcel.receiptPath))

    return (
        <div className="flex items-center justify-start gap-1.5">
            <ActionIcon
                label="พิมพ์ใบปะหน้า"
                onClick={onPrintLabel}
                disabled={!canPrintLabel || printingType !== null}
            >
                {printingType === 'label' ? (
                    <span className="size-4 animate-spin rounded-full border-2 border-[#168579]/30 border-t-[#168579]" aria-hidden="true" />
                ) : (
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-4" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M7 8V3h10v5M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2M7 14h10v7H7z" />
                        <path strokeLinecap="round" d="M17 11h.01" />
                    </svg>
                )}
            </ActionIcon>
            <ActionIcon
                label="พิมพ์ใบเสร็จ"
                onClick={onPrintReceipt}
                disabled={!canPrintReceipt || printingType !== null}
            >
                {printingType === 'receipt' ? (
                    <span className="size-4 animate-spin rounded-full border-2 border-[#168579]/30 border-t-[#168579]" aria-hidden="true" />
                ) : (
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-4" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7" />
                    </svg>
                )}
            </ActionIcon>
            <ActionIcon label="รายละเอียดออเดอร์" onClick={onDetails}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-4" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 11v5m0-8h.01" />
                </svg>
            </ActionIcon>
            {parcel.pkgStatus === 12 && parcel.canCancel ? (
                <ActionIcon label="เรียกคืนพัสดุ" onClick={onCancel}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-4" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 14 4 9l5-5M4 9h9a7 7 0 1 1-6.3 10" />
                    </svg>
                </ActionIcon>
            ) : null}
        </div>
    )
}

function ParcelSkeleton() {
    return (
        <div role="status" aria-label="กำลังโหลดรายการพัสดุ" className="space-y-3">
            <span className="sr-only">กำลังโหลดรายการพัสดุ</span>
            <div className="hidden overflow-hidden rounded-2xl border border-[#DCE9E7] bg-white sm:block">
                <div className="grid grid-cols-7 gap-5 border-b border-slate-100 px-5 py-4">
                    {[0, 1, 2, 3, 4, 5, 6].map((item) => (
                        <span
                            key={item}
                            className="h-3 rounded bg-slate-200 motion-safe:animate-pulse motion-reduce:animate-none"
                        />
                    ))}
                </div>
                {[0, 1, 2, 3, 4].map((row) => (
                    <div key={row} className="grid grid-cols-7 gap-5 border-b border-slate-100 px-5 py-5">
                        {[0, 1, 2, 3, 4, 5, 6].map((item) => (
                            <span
                                key={item}
                                className="h-4 rounded bg-slate-100 motion-safe:animate-pulse motion-reduce:animate-none"
                            />
                        ))}
                    </div>
                ))}
            </div>
            <div className="space-y-3 sm:hidden">
                {[0, 1, 2].map((item) => (
                    <div key={item} className="space-y-3 rounded-2xl border border-[#DCE9E7] bg-white p-4">
                        <span className="block h-4 w-2/3 rounded bg-slate-200 motion-safe:animate-pulse motion-reduce:animate-none" />
                        <span className="block h-4 w-1/2 rounded bg-slate-100 motion-safe:animate-pulse motion-reduce:animate-none" />
                        <span className="block h-4 w-4/5 rounded bg-slate-100 motion-safe:animate-pulse motion-reduce:animate-none" />
                    </div>
                ))}
            </div>
        </div>
    )
}

export default function ParcelsPage() {
    const { info } = useInfo()
    const [filters, setFilters] = useState<ParcelFilters>(createDefaultFilters)
    const [draftFilters, setDraftFilters] = useState<ParcelFilters>(filters)
    const [page, setPage] = useState(1)
    const [pageInput, setPageInput] = useState('1')
    const [refreshKey, setRefreshKey] = useState(0)
    const [selectedParcel, setSelectedParcel] = useState<ParcelRecord | null>(null)
    const [actionNotice, setActionNotice] = useState<string | null>(null)
    const [actionError, setActionError] = useState<string | null>(null)
    const [printingAction, setPrintingAction] = useState<{
        parcelId: string
        type: 'label' | 'receipt'
    } | null>(null)
    const [cancelParcel, setCancelParcel] = useState<ParcelRecord | null>(null)
    const [cancelReason, setCancelReason] = useState<CancelReason | ''>('')
    const [cancelLoading, setCancelLoading] = useState(false)
    const [cancelError, setCancelError] = useState<string | null>(null)
    const [selectedLabelIds, setSelectedLabelIds] = useState<Set<string>>(() => new Set())
    const [labelPrintLoading, setLabelPrintLoading] = useState(false)
    const [receiptPrintLoading, setReceiptPrintLoading] = useState(false)
    const [labelPrintError, setLabelPrintError] = useState<string | null>(null)
    const selectAllRef = useRef<HTMLInputElement | null>(null)
    const dataHeaderRowRef = useRef<HTMLTableRowElement | null>(null)
    const actionHeaderRowRef = useRef<HTMLTableRowElement | null>(null)
    const dataRowRefs = useRef<Array<HTMLTableRowElement | null>>([])
    const actionRowRefs = useRef<Array<HTMLTableRowElement | null>>([])
    const [queryState, setQueryState] = useState<{
        requestKey: string
        data: ParcelPage | null
        error: string | null
    } | null>(null)
    const [filterError, setFilterError] = useState<string | null>(null)
    const agentId = info?.id
    const requestKey = JSON.stringify([
        agentId,
        filters.startDate,
        filters.startTime,
        filters.endDate,
        filters.endTime,
        filters.expressPkgNum,
        filters.senderPhone,
        filters.senderName,
        filters.receiverName,
        filters.receiverPhone,
        filters.expressCode,
        filters.pkgStatus,
        filters.pageSize,
        page,
        refreshKey,
    ])
    const queryMatches = queryState?.requestKey === requestKey
    const data = queryState?.data ?? null
    const loading = Boolean(agentId) && !queryMatches
    const error = agentId
        ? queryMatches
            ? queryState.error
            : null
        : 'ไม่พบข้อมูลร้านค้าสำหรับโหลดรายการพัสดุ'

    useEffect(() => {
        if (!data?.records.length) return

        const syncRowHeights = () => {
            const headerHeight = dataHeaderRowRef.current?.getBoundingClientRect().height
            if (headerHeight && actionHeaderRowRef.current) {
                actionHeaderRowRef.current.style.height = `${headerHeight}px`
            }

            data.records.forEach((_, index) => {
                const sourceRow = dataRowRefs.current[index]
                const actionRow = actionRowRefs.current[index]
                if (sourceRow && actionRow) {
                    actionRow.style.height = `${sourceRow.getBoundingClientRect().height}px`
                }
            })
        }

        syncRowHeights()
        if (typeof ResizeObserver === 'undefined') return

        const observer = new ResizeObserver(syncRowHeights)
        if (dataHeaderRowRef.current) observer.observe(dataHeaderRowRef.current)
        dataRowRefs.current.slice(0, data.records.length).forEach((row) => {
            if (row) observer.observe(row)
        })

        return () => observer.disconnect()
    }, [data?.records])

    useEffect(() => {
        let current = true
        const controller = new AbortController()

        if (!agentId) {
            return () => {
                current = false
                controller.abort()
            }
        }

        const payload: PackageListPayload = {
            startTime: `${filters.startDate} ${filters.startTime}:00`,
            endTime: `${filters.endDate} ${filters.endTime}:00`,
            expressCode: filters.expressCode,
            pageIndex: page,
            interFlag: 0,
            pageSize: filters.pageSize,
            pkgStatus: filters.pkgStatus,
            expressPkgNum: filters.expressPkgNum.trim().toUpperCase(),
            senderPhone: filters.senderPhone.trim(),
            senderName: filters.senderName.trim(),
            receiverName: filters.receiverName.trim(),
            contactName: '',
            receiverPhone: filters.receiverPhone.trim(),
            isSender: '',
            payStatus: 2,
        }

        void (async () => {
            try {
                const client = new session.init()
                const result = await client.fetch<PackageListPayload, PackageListResult>(
                    'POST',
                    '/api/mysave/package-list',
                    payload,
                    { signal: controller.signal },
                )

                if (!current) return
                if (result.code !== 200 || !result.data || !Array.isArray(result.data.records)) {
                    setQueryState({
                        requestKey,
                        data: null,
                        error: result.msg || 'ไม่สามารถโหลดรายการพัสดุได้',
                    })
                    return
                }

                setQueryState({ requestKey, data: result.data, error: null })
            } catch (requestError) {
                if (!current) return
                setQueryState({
                    requestKey,
                    data: null,
                    error:
                        requestError instanceof Error
                            ? requestError.message
                            : 'ไม่สามารถโหลดรายการพัสดุได้',
                })
            }
        })()

        return () => {
            current = false
            controller.abort()
        }
    }, [agentId, filters, page, refreshKey, requestKey])

    function updateDraft<K extends keyof ParcelFilters>(key: K, value: ParcelFilters[K]) {
        setDraftFilters((current) => ({ ...current, [key]: value }))
    }

    function applyFilters(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault()
        const start = `${draftFilters.startDate} ${draftFilters.startTime}`
        const end = `${draftFilters.endDate} ${draftFilters.endTime}`
        if (start > end) {
            setFilterError('วันและเวลาเริ่มต้นต้องไม่อยู่หลังวันและเวลาสิ้นสุด')
            return
        }
        setFilterError(null)
        setPage(1)
        setPageInput('1')
        setSelectedLabelIds(new Set())
        setLabelPrintError(null)
        setFilters({ ...draftFilters })
    }

    function resetFilters() {
        const defaults = createDefaultFilters()
        setDraftFilters(defaults)
        setFilters(defaults)
        setFilterError(null)
        setPage(1)
        setPageInput('1')
        setSelectedLabelIds(new Set())
        setLabelPrintError(null)
    }

    const totalPages = Math.max(data?.pages ?? 1, 1)
    const printableRecords = data?.records.filter(hasPrintableLabel) ?? []
    const selectedPrintableCount = printableRecords.filter((parcel) =>
        selectedLabelIds.has(parcel.id),
    ).length
    const allPrintableSelected =
        printableRecords.length > 0 && selectedPrintableCount === printableRecords.length
    const somePrintableSelected = selectedPrintableCount > 0 && !allPrintableSelected

    useEffect(() => {
        if (selectAllRef.current) {
            selectAllRef.current.indeterminate = somePrintableSelected
        }
    }, [somePrintableSelected])

    async function copyTrackingNumber(trackingNumber: string) {
        try {
            if (!navigator.clipboard) throw new Error('Clipboard API is unavailable')
            await navigator.clipboard.writeText(trackingNumber)
            setActionNotice(`คัดลอกเลขพัสดุ ${trackingNumber} แล้ว`)
        } catch {
            setActionNotice('คัดลอกเลขพัสดุไม่สำเร็จ กรุณาคัดลอกด้วยตนเอง')
        }
    }

    function openCancelDialog(parcel: ParcelRecord) {
        setCancelParcel(parcel)
        setCancelReason('')
        setCancelError(null)
    }

    function closeCancelDialog() {
        if (cancelLoading) return
        setCancelParcel(null)
        setCancelReason('')
        setCancelError(null)
    }

    async function confirmCancel() {
        if (!cancelParcel || !cancelReason || cancelLoading) return

        setCancelLoading(true)
        setCancelError(null)
        try {
            const client = new session.init()
            const result = await client.fetch<PackageCancelPayload, PackageCancelResult>(
                'POST',
                '/api/mysave/package-cancel',
                { pkgId: cancelParcel.id, cancelReason },
            )

            if (result.code !== 200 || !result.data) {
                setCancelError(result.msg || 'ไม่สามารถเรียกคืนพัสดุได้')
                return
            }
            if (!result.data.operateFalg) {
                setCancelError(result.data.operateErrorDesc || result.msg || 'ไม่สามารถเรียกคืนพัสดุได้')
                return
            }

            setCancelParcel(null)
            setCancelReason('')
            setActionNotice(`เรียกคืนพัสดุ ${result.data.expressPkgNum || getTrackingNumber(cancelParcel)} สำเร็จ`)
            setRefreshKey((current) => current + 1)
        } catch (requestError) {
            setCancelError(
                requestError instanceof Error
                    ? requestError.message
                    : 'ไม่สามารถเรียกคืนพัสดุได้',
            )
        } finally {
            setCancelLoading(false)
        }
    }

    function toggleLabelSelection(parcel: ParcelRecord) {
        if (!hasPrintableLabel(parcel)) return
        setSelectedLabelIds((current) => {
            const next = new Set(current)
            if (next.has(parcel.id)) next.delete(parcel.id)
            else next.add(parcel.id)
            return next
        })
        setLabelPrintError(null)
    }

    function toggleAllLabelSelection() {
        const selectable = data?.records.filter(hasPrintableLabel) ?? []
        const allSelected =
            selectable.length > 0 && selectable.every((parcel) => selectedLabelIds.has(parcel.id))

        setSelectedLabelIds((current) => {
            const next = new Set(current)
            selectable.forEach((parcel) => {
                if (allSelected) next.delete(parcel.id)
                else next.add(parcel.id)
            })
            return next
        })
        setLabelPrintError(null)
    }

    async function openPrintWindowWithUrl(
        resolveUrl: () => Promise<string | null>,
        errorFallback: string,
    ): Promise<{ ok: true } | { ok: false; error: string }> {
        const printWindow = window.open('', '_blank')
        if (!printWindow) {
            return {
                ok: false,
                error: 'เปิดหน้าพิมพ์ไม่ได้ กรุณาอนุญาต popup แล้วลองอีกครั้ง',
            }
        }

        printWindow.opener = null
        try {
            const printUrl = await resolveUrl()
            if (!printUrl) {
                throw new Error(errorFallback)
            }
            printWindow.location.href = printUrl
            return { ok: true }
        } catch (requestError) {
            printWindow.close()
            return {
                ok: false,
                error: requestError instanceof Error ? requestError.message : errorFallback,
            }
        }
    }

    async function printSingleLabel(parcel: ParcelRecord) {
        if (printingAction) return
        const fallbackUrl = getParcelFileUrl(parcel.pkgPath)
        if (!hasPrintableLabel(parcel) && !fallbackUrl) return

        setPrintingAction({ parcelId: parcel.id, type: 'label' })
        setActionError(null)
        try {
            const outcome = await openPrintWindowWithUrl(async () => {
                if (!hasPrintableLabel(parcel)) return fallbackUrl
                const client = new session.init()
                const result = await client.fetch<PrintLabelPayload, PrintLabelResult>(
                    'POST',
                    '/api/mysave/print-label',
                    [parcel.carRow.trim()],
                )
                const printUrl = result.data?.url ? getParcelFileUrl(result.data.url) : null
                if (result.code !== 200 || !printUrl) {
                    if (fallbackUrl) return fallbackUrl
                    throw new Error(result.msg || 'ไม่สามารถสร้างใบปะหน้าได้')
                }
                return printUrl
            }, 'ไม่สามารถสร้างใบปะหน้าได้')

            if (outcome.ok === false) {
                setActionError(outcome.error)
                return
            }
            setActionNotice(`เปิดใบปะหน้าสำหรับ ${getTrackingNumber(parcel) || parcel.id} แล้ว`)
        } finally {
            setPrintingAction(null)
        }
    }

    async function printSingleReceipt(parcel: ParcelRecord) {
        if (printingAction) return
        const fallbackUrl = getParcelFileUrl(parcel.receiptPath)
        if (!hasPrintableReceipt(parcel) && !fallbackUrl) return

        setPrintingAction({ parcelId: parcel.id, type: 'receipt' })
        setActionError(null)
        try {
            const outcome = await openPrintWindowWithUrl(async () => {
                if (!hasPrintableReceipt(parcel)) return fallbackUrl
                const client = new session.init()
                const result = await client.fetch<PrintReceiptPayload, PrintReceiptResult>(
                    'POST',
                    '/api/mysave/print-receipt',
                    { cashCounterId: parcel.batchNum.trim() },
                )
                const printUrl = result.data?.url ? getParcelFileUrl(result.data.url) : null
                if (result.code !== 200 || !printUrl) {
                    if (fallbackUrl) return fallbackUrl
                    throw new Error(result.msg || 'ไม่สามารถสร้างใบเสร็จได้')
                }
                return printUrl
            }, 'ไม่สามารถสร้างใบเสร็จได้')

            if (outcome.ok === false) {
                setActionError(outcome.error)
                return
            }
            setActionNotice(`เปิดใบเสร็จสำหรับ ${getTrackingNumber(parcel) || parcel.id} แล้ว`)
        } finally {
            setPrintingAction(null)
        }
    }

    async function printSelectedLabels() {
        const selected = data?.records.filter(
            (parcel) => selectedLabelIds.has(parcel.id) && hasPrintableLabel(parcel),
        ) ?? []
        if (!selected.length || labelPrintLoading || receiptPrintLoading) return

        setLabelPrintLoading(true)
        setLabelPrintError(null)
        try {
            const outcome = await openPrintWindowWithUrl(async () => {
                const client = new session.init()
                const result = await client.fetch<PrintLabelPayload, PrintLabelResult>(
                    'POST',
                    '/api/mysave/print-label',
                    selected.map((parcel) => parcel.carRow.trim()),
                )
                const printUrl = result.data?.url ? getParcelFileUrl(result.data.url) : null
                if (result.code !== 200 || !printUrl) {
                    throw new Error(result.msg || 'ไม่สามารถสร้างใบปะหน้าได้')
                }
                return printUrl
            }, 'ไม่สามารถสร้างใบปะหน้าได้')

            if (outcome.ok === false) {
                setLabelPrintError(outcome.error)
                return
            }
            setSelectedLabelIds(new Set())
            setActionNotice(`เปิดใบปะหน้าสำหรับ ${selected.length} รายการแล้ว`)
        } finally {
            setLabelPrintLoading(false)
        }
    }

    async function printSelectedReceipts() {
        const selected = data?.records.filter((parcel) => selectedLabelIds.has(parcel.id)) ?? []
        if (!selected.length || labelPrintLoading || receiptPrintLoading) return

        const printable = selected.filter(
            (parcel) => hasPrintableReceipt(parcel) || Boolean(getParcelFileUrl(parcel.receiptPath)),
        )
        if (printable.length === 0) {
            setLabelPrintError('รายการที่เลือกยังไม่มีข้อมูลใบเสร็จ')
            return
        }

        const groups = new Map<string, ParcelRecord[]>()
        for (const parcel of printable) {
            const key = parcel.batchNum.trim() || `__fallback_${parcel.id}`
            const list = groups.get(key) ?? []
            list.push(parcel)
            groups.set(key, list)
        }

        setReceiptPrintLoading(true)
        setLabelPrintError(null)
        try {
            const client = new session.init()
            let openedCount = 0
            for (const [key, group] of groups.entries()) {
                const first = group[0]
                const fallbackUrl = getParcelFileUrl(first.receiptPath)
                if (key.startsWith('__fallback_')) {
                    if (fallbackUrl) {
                        window.open(fallbackUrl, '_blank', 'noopener,noreferrer')
                        openedCount += 1
                    }
                    continue
                }
                const outcome = await openPrintWindowWithUrl(async () => {
                    const result = await client.fetch<PrintReceiptPayload, PrintReceiptResult>(
                        'POST',
                        '/api/mysave/print-receipt',
                        {
                            cashCounterId: key,
                            counterOrderIdList: group.map((p) => p.id),
                        },
                    )
                    const printUrl = result.data?.url ? getParcelFileUrl(result.data.url) : null
                    if (result.code !== 200 || !printUrl) {
                        if (fallbackUrl) return fallbackUrl
                        throw new Error(result.msg || 'ไม่สามารถสร้างใบเสร็จได้')
                    }
                    return printUrl
                }, 'ไม่สามารถสร้างใบเสร็จได้')

                if (outcome.ok === false) {
                    setLabelPrintError(outcome.error)
                    return
                }
                openedCount += 1
            }

            if (openedCount > 0) {
                setSelectedLabelIds(new Set())
                setActionNotice(`เปิดใบเสร็จสำหรับ ${printable.length} รายการแล้ว`)
            }
        } finally {
            setReceiptPrintLoading(false)
        }
    }

    function jumpToPage(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault()
        const targetPage = Number(pageInput)
        if (!Number.isInteger(targetPage) || targetPage < 1 || targetPage > totalPages) {
            setActionNotice(`กรุณาระบุหน้าระหว่าง 1 ถึง ${totalPages}`)
            return
        }
        setPage(targetPage)
        setSelectedLabelIds(new Set())
        setLabelPrintError(null)
    }

    return (
        <div className="mx-auto max-w-7xl space-y-5">
            <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                    <p className="text-sm font-medium text-[#168579]">จัดการการจัดส่ง</p>
                    <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#183C43]">
                        รายการพัสดุ
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">
                        ค้นหาพัสดุและตรวจสอบสถานะการจัดส่ง
                    </p>
                </div>
                <button
                    type="button"
                    onClick={() => {
                        setSelectedLabelIds(new Set())
                        setLabelPrintError(null)
                        setRefreshKey((current) => current + 1)
                    }}
                    disabled={loading}
                    className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 self-start rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:border-[#9BCBC3] hover:text-[#126E65] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#168579] disabled:cursor-not-allowed disabled:opacity-60 sm:self-auto"
                >
                    <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        className={`size-4 ${loading ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                    >
                        <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M20 7v5h-5M4 17v-5h5m-4.1-3a8 8 0 0 1 13.2-2L20 12M4 12l1.9 5a8 8 0 0 0 13.2-2"
                        />
                    </svg>
                    รีเฟรช
                </button>
            </section>

            <section className="rounded-2xl border border-[#DCE9E7] bg-white p-4 sm:p-5">
                <form onSubmit={applyFilters} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    <label className="text-xs font-semibold text-slate-600">
                        เลขพัสดุ
                        <input
                            type="search"
                            maxLength={45}
                            value={draftFilters.expressPkgNum}
                            onChange={(event) => updateDraft('expressPkgNum', event.target.value)}
                            placeholder="กรอกเลขพัสดุ"
                            className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal text-slate-800 outline-hidden placeholder:text-slate-400 focus:border-[#168579] focus:ring-3 focus:ring-[#168579]/15"
                        />
                    </label>
                    <label className="text-xs font-semibold text-slate-600">
                        เบอร์ผู้ส่ง
                        <input
                            type="tel"
                            maxLength={20}
                            value={draftFilters.senderPhone}
                            onChange={(event) => updateDraft('senderPhone', event.target.value)}
                            placeholder="กรอกเบอร์ผู้ส่ง"
                            className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal text-slate-800 outline-hidden placeholder:text-slate-400 focus:border-[#168579] focus:ring-3 focus:ring-[#168579]/15"
                        />
                    </label>
                    <label className="text-xs font-semibold text-slate-600">
                        ขนส่ง
                        <span className="relative mt-1.5 block">
                            <select
                                value={draftFilters.expressCode}
                                onChange={(event) => updateDraft('expressCode', event.target.value)}
                                className="h-10 w-full cursor-pointer appearance-none rounded-lg border border-slate-200 bg-white ps-3 pe-10 text-sm font-normal text-slate-800 outline-hidden focus:border-[#168579] focus:ring-3 focus:ring-[#168579]/15"
                            >
                                <option value="">ทุกบริษัท</option>
                                <option value="FLASH">FLASH</option>
                                <option value="KEX">KEX</option>
                                <option value="THAIPOST">THAIPOST</option>
                            </select>
                            <SelectChevron />
                        </span>
                    </label>
                    <label className="text-xs font-semibold text-slate-600">
                        ผู้ส่ง
                        <input
                            type="search"
                            maxLength={100}
                            value={draftFilters.senderName}
                            onChange={(event) => updateDraft('senderName', event.target.value)}
                            placeholder="กรอกชื่อผู้ส่ง"
                            className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal text-slate-800 outline-hidden placeholder:text-slate-400 focus:border-[#168579] focus:ring-3 focus:ring-[#168579]/15"
                        />
                    </label>
                    <label className="text-xs font-semibold text-slate-600">
                        ผู้รับ
                        <input
                            type="search"
                            maxLength={100}
                            value={draftFilters.receiverName}
                            onChange={(event) => updateDraft('receiverName', event.target.value)}
                            placeholder="กรอกชื่อผู้รับ"
                            className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal text-slate-800 outline-hidden placeholder:text-slate-400 focus:border-[#168579] focus:ring-3 focus:ring-[#168579]/15"
                        />
                    </label>
                    <label className="text-xs font-semibold text-slate-600">
                        สถานะออเดอร์
                        <span className="relative mt-1.5 block">
                            <select
                                value={draftFilters.pkgStatus}
                                onChange={(event) => updateDraft('pkgStatus', event.target.value)}
                                className="h-10 w-full cursor-pointer appearance-none rounded-lg border border-slate-200 bg-white ps-3 pe-10 text-sm font-normal text-slate-800 outline-hidden focus:border-[#168579] focus:ring-3 focus:ring-[#168579]/15"
                            >
                                <option value="">ทุกสถานะ</option>
                                {STATUS_OPTIONS.map((status) => (
                                    <option key={status.value} value={status.value}>
                                        {status.label}
                                    </option>
                                ))}
                            </select>
                            <SelectChevron />
                        </span>
                    </label>
                    <div className="min-w-0 xl:col-span-2">
                        <DateRangePicker
                            value={draftFilters}
                            onChange={(range) => setDraftFilters((current) => ({ ...current, ...range }))}
                        />
                    </div>
                    <label className="text-xs sm:pt-2 font-semibold text-slate-600">
                        เบอร์โทรผู้รับ
                        <input
                            type="tel"
                            maxLength={20}
                            value={draftFilters.receiverPhone}
                            onChange={(event) => updateDraft('receiverPhone', event.target.value)}
                            placeholder="กรอกเบอร์ผู้รับ"
                            className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal text-slate-800 outline-hidden placeholder:text-slate-400 focus:border-[#168579] focus:ring-3 focus:ring-[#168579]/15"
                        />
                    </label>
                    <div className="flex flex-wrap items-end gap-2 sm:col-span-2 xl:col-span-3">
                        <label className="text-xs font-semibold text-slate-600">
                            แสดงต่อหน้า
                            <span className="relative mt-1.5 block">
                                <select
                                    value={draftFilters.pageSize}
                                    onChange={(event) => updateDraft('pageSize', Number(event.target.value))}
                                    className="h-10 w-full cursor-pointer appearance-none rounded-lg border border-slate-200 bg-white ps-3 pe-10 text-sm font-normal text-slate-800 outline-hidden focus:border-[#168579] focus:ring-3 focus:ring-[#168579]/15"
                                >
                                    {PAGE_SIZES.map((size) => (
                                        <option key={size} value={size}>{size}</option>
                                    ))}
                                </select>
                                <SelectChevron />
                            </span>
                        </label>
                        <button
                            type="submit"
                            className="inline-flex h-10 cursor-pointer items-center justify-center rounded-lg bg-[#183C43] px-5 text-sm font-semibold text-white transition hover:bg-[#126E65] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#168579]"
                        >
                            ค้นหา
                        </button>
                        <button
                            type="button"
                            onClick={resetFilters}
                            className="inline-flex h-10 cursor-pointer items-center justify-center rounded-lg px-4 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#168579]"
                        >
                            ล้างตัวกรอง
                        </button>
                    </div>
                </form>
                {filterError ? (
                    <p role="alert" className="mt-3 text-sm font-medium text-rose-700">
                        {filterError}
                    </p>
                ) : null}
            </section>

            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <p className="text-slate-600">
                    {data
                        ? <>พบ <span className="font-bold tabular-nums text-[#183C43]">{formatNumber(data.total)}</span> รายการ</>
                        : 'รายการพัสดุ'}
                </p>
                {data && data.total > 0 ? (
                    <p className="text-xs text-slate-500">
                        หน้า {formatNumber(data.current)} จาก {formatNumber(totalPages)}
                    </p>
                ) : null}
            </div>
            {actionNotice ? (
                <p role="status" className="text-sm text-[#126E65]">
                    {actionNotice}
                </p>
            ) : null}
            {actionError ? (
                <p role="alert" className="text-sm font-medium text-rose-700">
                    {actionError}
                </p>
            ) : null}

            {error ? (
                <div
                    role="alert"
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 sm:flex-row sm:items-center"
                >
                    <div>
                        <h3 className="font-semibold text-rose-900">โหลดรายการพัสดุไม่สำเร็จ</h3>
                        <p className="mt-1 text-sm text-rose-800">{error}</p>
                    </div>
                    <button
                        type="button"
                        onClick={() => setRefreshKey((current) => current + 1)}
                        className="min-h-10 cursor-pointer self-start rounded-lg bg-rose-800 px-4 text-sm font-semibold text-white transition hover:bg-rose-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-800 sm:self-auto"
                    >
                        ลองอีกครั้ง
                    </button>
                </div>
            ) : null}

            {loading && !queryState ? (
                <ParcelSkeleton />
            ) : error ? null : data?.records.length ? (
                <div className={`space-y-4 transition-opacity ${loading ? 'pointer-events-none opacity-60' : ''}`}>
                    <div className="hidden overflow-hidden rounded-2xl border border-[#DCE9E7] bg-white sm:flex">
                        <div className="min-w-0 flex-1 overflow-x-auto">
                            <table className="w-full min-w-263.5 table-auto text-left text-sm">
                                <thead className="h-12 bg-[#F4F8F7] text-xs font-semibold text-slate-500">
                                    <tr ref={dataHeaderRowRef}>
                                        <th scope="col" className="w-11 min-w-11 px-3 py-3.5">
                                            <input
                                                ref={selectAllRef}
                                                type="checkbox"
                                                checked={allPrintableSelected}
                                                onChange={toggleAllLabelSelection}
                                                disabled={!printableRecords.length || labelPrintLoading}
                                                aria-label="เลือกพัสดุที่พิมพ์ใบปะหน้าได้ทั้งหมดในหน้านี้"
                                                className="size-4 cursor-pointer accent-[#168579] disabled:cursor-not-allowed"
                                            />
                                        </th>
                                        <th scope="col" className="w-40 min-w-40 px-5 py-3.5">วันที่</th>
                                        <th scope="col" className="w-32.5 min-w-32.5 px-5 py-3.5">ขนส่ง</th>
                                        <th scope="col" className="w-52 min-w-52 px-5 py-3.5">เลขพัสดุ</th>
                                        <th scope="col" className="w-37 min-w-37 px-5 py-3.5">สถานะออเดอร์</th>
                                        <th scope="col" className="whitespace-nowrap px-5 py-3.5">ผู้ส่ง</th>
                                        <th scope="col" className="whitespace-nowrap px-5 py-3.5">ผู้รับ</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {data.records.map((parcel, index) => (
                                        <tr
                                            key={parcel.id}
                                            ref={(row) => {
                                                dataRowRefs.current[index] = row
                                            }}
                                            className="h-14"
                                        >
                                            <td className="w-11 min-w-11 px-3 py-2">
                                                <input
                                                    type="checkbox"
                                                    checked={selectedLabelIds.has(parcel.id)}
                                                    onChange={() => toggleLabelSelection(parcel)}
                                                    disabled={!hasPrintableLabel(parcel) || labelPrintLoading}
                                                    aria-label={`เลือกพัสดุ ${getTrackingNumber(parcel) || parcel.id}`}
                                                    className="size-4 cursor-pointer accent-[#168579] disabled:cursor-not-allowed"
                                                />
                                            </td>
                                            <td className="w-40 min-w-40 whitespace-nowrap px-5 py-2 text-xs tabular-nums text-slate-600">
                                                {formatDateTime(parcel.createTime)}
                                            </td>
                                            <td className="w-32.5 min-w-32.5 px-5 py-2">
                                                <p className="truncate font-medium text-slate-700">
                                                    {parcel.expressName || parcel.expressCode || '—'}
                                                </p>
                                            </td>
                                            <td className="w-52 min-w-52 px-5 py-2">
                                                {getTrackingNumber(parcel) ? (
                                                    <div className="flex items-center gap-1.5">
                                                        <a
                                                            href={`https://thaipost.maskflow.online/tracking/fle/${encodeURIComponent(getTrackingNumber(parcel))}`}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="inline-block min-w-[17ch] shrink-0 whitespace-nowrap font-mono font-semibold tracking-[0.04em] text-[#126E65] underline decoration-[#9BCBC3] underline-offset-2 hover:text-[#183C43] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#168579]"
                                                        >
                                                            {getTrackingNumber(parcel)}
                                                        </a>
                                                        <ActionIcon
                                                            label="คัดลอกเลขพัสดุ"
                                                            onClick={() => void copyTrackingNumber(getTrackingNumber(parcel))}
                                                        >
                                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-4" aria-hidden="true">
                                                                <rect x="8" y="8" width="12" height="12" rx="2" />
                                                                <path strokeLinecap="round" strokeLinejoin="round" d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" />
                                                            </svg>
                                                        </ActionIcon>
                                                    </div>
                                                ) : '—'}
                                                {parcel.pkgDesc ? (
                                                    <p className="mt-1 max-w-48 truncate text-xs text-slate-500">
                                                        {parcel.pkgDesc}
                                                    </p>
                                                ) : null}
                                            </td>
                                            <td className="w-37 min-w-37 px-5 py-2">
                                                <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${getStatusStyle(parcel.pkgStatus)}`}>
                                                    {getStatusLabel(parcel.pkgStatus)}
                                                </span>
                                            </td>
                                            <td className="whitespace-nowrap px-5 py-2">
                                                <p className="font-medium text-slate-800">{parcel.senderName || '—'}</p>
                                                <p className="mt-1 text-xs tabular-nums text-slate-500">{parcel.senderPhone || '—'}</p>
                                            </td>
                                            <td className="whitespace-nowrap px-5 py-2">
                                                <p className="font-medium text-slate-800">{parcel.receiverName || '—'}</p>
                                                <p className="mt-1 text-xs tabular-nums text-slate-500">{parcel.receiverPhone || '—'}</p>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <div className="w-47 shrink-0 border-l border-[#DCE9E7] shadow">
                            <table className="w-full table-fixed text-left text-sm">
                                <thead className="h-12 bg-[#F4F8F7] text-xs font-semibold text-slate-500">
                                    <tr ref={actionHeaderRowRef}>
                                        <th scope="col" className="px-3 py-3.5 text-center">ดำเนินการ</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {data.records.map((parcel, index) => (
                                        <tr
                                            key={parcel.id}
                                            ref={(row) => {
                                                actionRowRefs.current[index] = row
                                            }}
                                            className="h-14"
                                        >
                                            <td className="px-3 py-2 align-middle">
                                                <ParcelActions
                                                    parcel={parcel}
                                                    printingType={printingAction?.parcelId === parcel.id ? printingAction.type : null}
                                                    onPrintLabel={() => void printSingleLabel(parcel)}
                                                    onPrintReceipt={() => void printSingleReceipt(parcel)}
                                                    onDetails={() => setSelectedParcel(parcel)}
                                                    onCancel={() => openCancelDialog(parcel)}
                                                />
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div className="space-y-3 sm:hidden">
                        {data.records.map((parcel) => (
                            <article
                                key={parcel.id}
                                className="rounded-2xl border border-[#DCE9E7] bg-white p-4"
                            >
                                <div className="flex items-start justify-between gap-3">
                                    <div className="flex min-w-0 items-start gap-2">
                                        <input
                                            type="checkbox"
                                            checked={selectedLabelIds.has(parcel.id)}
                                            onChange={() => toggleLabelSelection(parcel)}
                                            disabled={!hasPrintableLabel(parcel) || labelPrintLoading}
                                            aria-label={`เลือกพัสดุ ${getTrackingNumber(parcel) || parcel.id}`}
                                            className="mt-0.5 size-4 shrink-0 cursor-pointer accent-[#168579] disabled:cursor-not-allowed"
                                        />
                                        <div className="min-w-0">
                                            <p className="text-xs tabular-nums text-slate-500">
                                                {formatDateTime(parcel.createTime)}
                                            </p>
                                            <p className="mt-1 font-medium text-slate-700">
                                                {parcel.expressName || parcel.expressCode || '—'}
                                            </p>
                                        </div>
                                    </div>
                                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${getStatusStyle(parcel.pkgStatus)}`}>
                                        {getStatusLabel(parcel.pkgStatus)}
                                    </span>
                                </div>
                                <div className="mt-3 border-t border-slate-100 pt-3">
                                    <p className="text-xs text-slate-500">เลขพัสดุ</p>
                                    <div className="mt-1 flex items-center gap-1.5">
                                        {getTrackingNumber(parcel) ? (
                                            <>
                                                <a
                                                    href={`https://thaipost.maskflow.online/tracking/fle/${encodeURIComponent(getTrackingNumber(parcel))}`}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-block min-w-[15ch] shrink-0 whitespace-nowrap font-mono font-semibold tracking-[0.04em] text-[#126E65] underline decoration-[#9BCBC3] underline-offset-2"
                                                >
                                                    {getTrackingNumber(parcel)}
                                                </a>
                                                <ActionIcon
                                                    label="คัดลอกเลขพัสดุ"
                                                    onClick={() => void copyTrackingNumber(getTrackingNumber(parcel))}
                                                >
                                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-4" aria-hidden="true">
                                                        <rect x="8" y="8" width="12" height="12" rx="2" />
                                                        <path strokeLinecap="round" strokeLinejoin="round" d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" />
                                                    </svg>
                                                </ActionIcon>
                                            </>
                                        ) : '—'}
                                    </div>
                                </div>
                                <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-sm">
                                    <div className="min-w-0">
                                        <p className="text-xs text-slate-500">ผู้ส่ง</p>
                                        <p className="mt-1 truncate font-medium text-slate-800">{parcel.senderName || '—'}</p>
                                        <p className="mt-0.5 text-xs tabular-nums text-slate-500">{parcel.senderPhone || '—'}</p>
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-xs text-slate-500">ผู้รับ</p>
                                        <p className="mt-1 truncate font-medium text-slate-800">{parcel.receiverName || '—'}</p>
                                        <p className="mt-0.5 text-xs tabular-nums text-slate-500">{parcel.receiverPhone || '—'}</p>
                                    </div>
                                </div>
                                {parcel.pkgDesc ? (
                                    <p className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-500">
                                        {parcel.pkgDesc}
                                    </p>
                                ) : null}
                                <div className="mt-3 border-t border-slate-100 pt-3">
                                    <ParcelActions
                                        parcel={parcel}
                                        printingType={printingAction?.parcelId === parcel.id ? printingAction.type : null}
                                        onPrintLabel={() => void printSingleLabel(parcel)}
                                        onPrintReceipt={() => void printSingleReceipt(parcel)}
                                        onDetails={() => setSelectedParcel(parcel)}
                                        onCancel={() => openCancelDialog(parcel)}
                                    />
                                </div>
                            </article>
                        ))}
                    </div>

                    {data.total > 0 ? (
                        <nav
                            aria-label="แบ่งหน้ารายการพัสดุ"
                            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DCE9E7] bg-white px-4 py-3"
                        >
                            <button
                                type="button"
                                disabled={page <= 1 || loading}
                                onClick={() => {
                                    const nextPage = Math.max(1, page - 1)
                                    setPage(nextPage)
                                    setPageInput(String(nextPage))
                                    setSelectedLabelIds(new Set())
                                    setLabelPrintError(null)
                                }}
                                className="h-9 cursor-pointer rounded-lg px-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                ก่อนหน้า
                            </button>
                            <form onSubmit={jumpToPage} className="flex items-center gap-2">
                                <label htmlFor="parcel-page-jump" className="text-xs text-slate-500">
                                    หน้า
                                </label>
                                <input
                                    id="parcel-page-jump"
                                    type="number"
                                    min={1}
                                    max={totalPages}
                                    value={pageInput}
                                    onChange={(event) => setPageInput(event.target.value)}
                                    aria-label="ไปยังหน้า"
                                    className="h-9 w-16 rounded-lg border border-slate-200 px-2 text-center text-sm tabular-nums outline-hidden focus:border-[#168579] focus:ring-3 focus:ring-[#168579]/15"
                                />
                                <span className="text-xs tabular-nums text-slate-500">
                                    จาก {formatNumber(totalPages)}
                                </span>
                                <button
                                    type="submit"
                                    disabled={loading}
                                    className="h-9 cursor-pointer rounded-lg bg-[#183C43] px-3 text-xs font-semibold text-white transition hover:bg-[#126E65] disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    ไป
                                </button>
                            </form>
                            <button
                                type="button"
                                disabled={page >= totalPages || loading}
                                onClick={() => {
                                    const nextPage = Math.min(totalPages, page + 1)
                                    setPage(nextPage)
                                    setPageInput(String(nextPage))
                                    setSelectedLabelIds(new Set())
                                    setLabelPrintError(null)
                                }}
                                className="h-9 cursor-pointer rounded-lg px-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                ถัดไป
                            </button>
                        </nav>
                    ) : null}
                </div>
            ) : error ? null : (
                <div className="rounded-2xl border border-[#DCE9E7] bg-white px-6 py-14 text-center">
                    <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-[#E5F3F0] text-[#168579]">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-6" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 3 3.75 7.5 12 12l8.25-4.5L12 3Zm-8.25 9L12 16.5l8.25-4.5M3.75 16.5 12 21l8.25-4.5" />
                        </svg>
                    </div>
                    <h3 className="mt-4 font-bold text-[#183C43]">ไม่พบพัสดุในช่วงเวลานี้</h3>
                    <p className="mt-1 text-sm text-slate-500">
                        ลองเปลี่ยนช่วงวันที่หรือเอาตัวกรองบางรายการออก
                    </p>
                </div>
            )}
            {selectedPrintableCount > 0 ? (
                <div className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-4 sm:bottom-6">
                    <div
                        role="status"
                        aria-live="polite"
                        className="pointer-events-auto flex w-full max-w-xl items-center gap-3 rounded-2xl border border-white/10 bg-[#183C43] px-3 py-3 text-white shadow-xl sm:px-4"
                    >
                        <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold">
                                เลือก {formatNumber(selectedPrintableCount)} รายการ
                            </p>
                            {labelPrintError ? (
                                <p role="alert" className="mt-1 text-xs text-rose-200">
                                    {labelPrintError}
                                </p>
                            ) : null}
                        </div>
                        <button
                            type="button"
                            onClick={() => void printSelectedReceipts()}
                            disabled={labelPrintLoading || receiptPrintLoading}
                            className="inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-3 text-sm font-semibold text-white transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-50 sm:px-4"
                        >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-4" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7" />
                            </svg>
                            {receiptPrintLoading ? 'กำลังสร้าง...' : 'พิมพ์บิล'}
                        </button>
                        <button
                            type="button"
                            onClick={() => void printSelectedLabels()}
                            disabled={labelPrintLoading || receiptPrintLoading}
                            className="inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-white px-3 text-sm font-semibold text-[#183C43] transition hover:bg-[#E5F3F0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-50 sm:px-4"
                        >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-4" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M7 8V3h10v5M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2M7 14h10v7H7z" />
                            </svg>
                            {labelPrintLoading ? 'กำลังสร้าง...' : 'พิมพ์ใบปะหน้า'}
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setSelectedLabelIds(new Set())
                                setLabelPrintError(null)
                            }}
                            disabled={labelPrintLoading || receiptPrintLoading}
                            aria-label="ล้างรายการที่เลือก"
                            className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-white/80 transition hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-4" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" d="m6 6 12 12M18 6 6 18" />
                            </svg>
                        </button>
                    </div>
                </div>
            ) : null}
            {cancelParcel ? (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget) closeCancelDialog()
                    }}
                >
                    <section
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="parcel-cancel-title"
                        aria-busy={cancelLoading}
                        className="w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-xl"
                    >
                        <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
                            <h3 id="parcel-cancel-title" className="text-lg font-bold text-[#183C43]">
                                เรียกคืนพัสดุ
                            </h3>
                            <p className="mt-1 break-all font-mono text-sm text-[#126E65]">
                                {getTrackingNumber(cancelParcel) || 'ไม่มีเลขพัสดุ'}
                            </p>
                        </div>
                        <div className="max-h-[55dvh] overflow-y-auto px-5 py-4 sm:px-6">
                            <fieldset disabled={cancelLoading}>
                                <legend className="mb-3 text-sm font-semibold text-slate-700">
                                    เลือกเหตุผลในการเรียกคืน
                                </legend>
                                <div className="space-y-2">
                                    {PACKAGE_CANCEL_REASONS.map((reason) => (
                                        <label
                                            key={reason}
                                            className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5 text-sm transition ${cancelReason === reason
                                                ? 'border-[#168579] bg-[#F0F8F6] text-[#183C43]'
                                                : 'border-slate-200 text-slate-700 hover:border-[#9BCBC3]'
                                                }`}
                                        >
                                            <input
                                                type="radio"
                                                name="package-cancel-reason"
                                                value={reason}
                                                checked={cancelReason === reason}
                                                onChange={() => {
                                                    setCancelReason(reason)
                                                    setCancelError(null)
                                                }}
                                                className="mt-0.5 size-4 shrink-0 accent-[#168579]"
                                            />
                                            <span>{reason}</span>
                                        </label>
                                    ))}
                                </div>
                            </fieldset>
                            {cancelError ? (
                                <p role="alert" className="mt-3 text-sm font-medium text-rose-700">
                                    {cancelError}
                                </p>
                            ) : null}
                        </div>
                        <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-4 sm:px-6">
                            <button
                                type="button"
                                onClick={closeCancelDialog}
                                disabled={cancelLoading}
                                className="h-10 cursor-pointer rounded-lg px-4 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                ปิด
                            </button>
                            <button
                                type="button"
                                onClick={() => void confirmCancel()}
                                disabled={!cancelReason || cancelLoading}
                                className="h-10 cursor-pointer rounded-lg bg-rose-700 px-4 text-sm font-semibold text-white transition hover:bg-rose-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {cancelLoading ? 'กำลังเรียกคืน...' : 'ยืนยันเรียกคืน'}
                            </button>
                        </div>
                    </section>
                </div>
            ) : null}
            {selectedParcel ? (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget) setSelectedParcel(null)
                    }}
                >
                    <section
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="parcel-detail-title"
                        className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl sm:p-6"
                    >
                        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
                            <div>
                                <h3 id="parcel-detail-title" className="text-lg font-bold text-[#183C43]">
                                    รายละเอียดออเดอร์
                                </h3>
                                <p className="mt-1 break-all font-mono text-sm font-semibold tracking-[0.04em] text-[#126E65]">
                                    {getTrackingNumber(selectedParcel) || 'ไม่มีเลขพัสดุ'}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelectedParcel(null)}
                                aria-label="ปิดรายละเอียด"
                                className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#168579]"
                            >
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-5" aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="m6 6 12 12M18 6 6 18" />
                                </svg>
                            </button>
                        </div>
                        <div className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-2">
                            <section className="min-w-0">
                                <h4 className="mb-1 border-b border-slate-200 pb-2 text-sm font-semibold text-slate-800">ข้อมูลพัสดุ</h4>
                                <Detail label="บริษัทขนส่ง" value={selectedParcel.expressName || selectedParcel.expressCode} />
                                <Detail label="รหัสขนส่ง" value={selectedParcel.channelExpressCode || selectedParcel.expressCode} />
                                <Detail label="สถานะออเดอร์" value={getStatusLabel(selectedParcel.pkgStatus)} />
                                <Detail label="วันที่สร้าง" value={formatDateTime(selectedParcel.createTime)} />
                                <Detail label="รายละเอียดพัสดุ" value={selectedParcel.pkgDesc} />
                                <Detail label="ประเภทพัสดุ" value={selectedParcel.pkgCategoryName} />
                                <Detail label="น้ำหนัก" value={selectedParcel.pkgWeight ? `${selectedParcel.pkgWeight} กก.` : ''} />
                                <Detail label="ขนาด" value={getParcelDimensions(selectedParcel)} />
                                <Detail label="มูลค่าพัสดุ" value={formatFee(selectedParcel.pkgPrice)} />
                                <Detail label="เลขชุดพัสดุ" value={selectedParcel.batchNum} />
                                <Detail label="เลขอ้างอิงคำสั่งซื้อ" value={selectedParcel.outTradeNo} />
                                <Detail label="เลขลูกค้า" value={selectedParcel.customerNo} />
                                <Detail label="เลขใบเสร็จ" value={selectedParcel.receiptCode} />
                            </section>
                            <section className="min-w-0">
                                <h4 className="mb-1 border-b border-slate-200 pb-2 text-sm font-semibold text-slate-800">ผู้ส่ง</h4>
                                <Detail label="ชื่อ" value={selectedParcel.senderName} />
                                <Detail label="เบอร์โทร" value={selectedParcel.senderPhone} />
                                <Detail label="อีเมล" value={selectedParcel.senderEmail} />
                                <Detail
                                    label="ที่อยู่"
                                    value={getParcelAddress(selectedParcel.senderAddress, [
                                        selectedParcel.senderStreet,
                                        selectedParcel.senderDistrict,
                                        selectedParcel.senderCity,
                                        selectedParcel.senderProvince,
                                        selectedParcel.senderArea,
                                        selectedParcel.senderPostcode,
                                        selectedParcel.senderCountry,
                                    ])}
                                />
                                <Detail label="ชื่อผู้ส่งจริง" value={selectedParcel.actualSenderName} />
                                <Detail label="เบอร์ผู้ส่งจริง" value={selectedParcel.actualSenderPhone} />
                                <Detail label="อีเมลผู้ส่งจริง" value={selectedParcel.actualSenderEmail} />
                            </section>
                            <section className="min-w-0">
                                <h4 className="mb-1 border-b border-slate-200 pb-2 text-sm font-semibold text-slate-800">ผู้รับ</h4>
                                <Detail label="ชื่อ" value={selectedParcel.receiverName} />
                                <Detail label="เบอร์โทร" value={selectedParcel.receiverPhone} />
                                <Detail label="อีเมล" value={selectedParcel.receiverEmail} />
                                <Detail
                                    label="ที่อยู่"
                                    value={getParcelAddress(selectedParcel.receiverAddress, [
                                        selectedParcel.receiverStreet,
                                        selectedParcel.receiverDistrict,
                                        selectedParcel.receiverCity,
                                        selectedParcel.receiverProvince,
                                        selectedParcel.receiverArea,
                                        selectedParcel.receiverPostcode,
                                        selectedParcel.receiverCountry,
                                    ])}
                                />
                            </section>
                            <section className="min-w-0">
                                <h4 className="mb-1 border-b border-slate-200 pb-2 text-sm font-semibold text-slate-800">ค่าบริการและชำระเงิน</h4>
                                <Detail label="ค่าขนส่งตามบิล" value={formatFee(selectedParcel.billFee)} />
                                <Detail label="ยอดชำระ" value={formatFee(selectedParcel.payFee)} />
                                <Detail label="ค่าขนส่ง" value={formatFee(selectedParcel.userFreightFee)} />
                                <Detail label="ค่าบริการรับเงินปลายทาง" value={formatFee(selectedParcel.userCodServiceFee)} />
                                <Detail label="ภาษีบริการปลายทาง" value={formatFee(selectedParcel.userCodServiceTaxFee)} />
                                <Detail label="ยอดเก็บเงินปลายทาง" value={formatFee(selectedParcel.codAmount)} />
                                <Detail label="ค่าพื้นที่ห่างไกล" value={formatFee(selectedParcel.userRemoteServiceFee)} />
                                <Detail label="ค่าพลังงาน" value={formatFee(selectedParcel.userFuelFee)} />
                                <Detail label="ค่าประกัน" value={formatFee(selectedParcel.insureAmount)} />
                                <Detail label="บริการประกัน" value={formatFee(selectedParcel.userInsuranceServiceFee)} />
                                <Detail label="บริการเร่งด่วน" value={formatFee(selectedParcel.userSppedServiceFee)} />
                                <Detail label="คูปอง" value={selectedParcel.couponCode} />
                                <Detail label="สกุลเงิน" value={selectedParcel.currency} />
                                <Detail label="วันที่ชำระ" value={formatDateTime(selectedParcel.payTime)} />
                            </section>
                            <section className="min-w-0 sm:col-span-2">
                                <h4 className="mb-1 border-b border-slate-200 pb-2 text-sm font-semibold text-slate-800">สถานะและเวลา</h4>
                                <div className="grid gap-x-8 sm:grid-cols-2">
                                    <Detail label="วันที่เข้ารับ" value={formatDateTime(selectedParcel.pickupTime)} />
                                    <Detail label="วันที่จัดส่งสำเร็จ" value={formatDateTime(selectedParcel.deliveredTime)} />
                                    <Detail label="วันที่แก้ไขล่าสุด" value={formatDateTime(selectedParcel.updateTime)} />
                                    <Detail label="สถานะเรียกคืน" value={selectedParcel.cancelFlag ? 'เรียกคืนแล้ว' : selectedParcel.canCancel ? 'เรียกคืนได้' : ''} />
                                    <Detail label="เหตุผลเรียกคืน" value={selectedParcel.cancelReason} />
                                    <Detail label="วันที่เรียกคืน" value={formatDateTime(selectedParcel.cancelTime)} />
                                    <Detail label="เรียกคืนโดย" value={selectedParcel.cancelBy} />
                                    <Detail label="พัสดุตีกลับ" value={selectedParcel.isReturn ? 'ใช่' : 'ไม่ใช่'} />
                                    <Detail label="ข้อความจากขนส่ง" value={selectedParcel.errorMessage} />
                                </div>
                            </section>
                        </div>
                    </section>
                </div>
            ) : null}
        </div>
    )
}

function Detail({ label, value }: { label: string; value: string | number | null | undefined }) {
    if (value === null || value === undefined || value === '' || value === '—') return null

    return (
        <div className="grid grid-cols-[minmax(7rem,0.9fr)_minmax(0,1.1fr)] items-start gap-3 border-b border-slate-100 py-1.5 last:border-0">
            <p className="text-xs leading-5 text-slate-500">{label}</p>
            <p className="wrap-break-word text-sm leading-5 text-slate-800">{value}</p>
        </div>
    )
}
