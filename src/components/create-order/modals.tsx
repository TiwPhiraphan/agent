import { useEffect, useState } from 'react'
import type {
    CashCounterListRecord,
    CashCounterListResult,
    CashCounterOrderItem,
    CodInfoItem,
    ExpressSizeItem,
    ExpressSizeListResult,
    ParcelItemInput,
} from '../../../worker/types/mysave/create-order'
import {
    PACKAGE_CANCEL_REASONS,
    type CancelReason,
    type Result as PackageCancelResult,
} from '../../../worker/types/mysave/package-cancel'
import type { Result as PackageInfoResult } from '../../../worker/types/mysave/package-info'

export const PRODUCT_CATEGORIES: Array<{ code: number; name: string }> = [
    { code: 0, name: 'เอกสาร' },
    { code: 1, name: 'อาหารแห้ง' },
    { code: 2, name: 'ของใช้' },
    { code: 3, name: 'อุปกรณ์ไอที' },
    { code: 4, name: 'เสื้อผ้า' },
    { code: 5, name: 'สื่อบันเทิง' },
    { code: 6, name: 'อะไหล่รถยนต์' },
    { code: 7, name: 'รองเท้า/กระเป๋า' },
    { code: 8, name: 'อุปกรณ์กีฬา' },
    { code: 9, name: 'เครื่องสำอางค์' },
    { code: 10, name: 'เฟอร์นิเจอร์' },
    { code: 11, name: 'ผลไม้' },
    { code: 99, name: 'อื่นๆ' },
]

export const ITEM_SIZES = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', 'ใหญ่', 'เล็ก'] as const

export const COD_PRODUCT_NAMES = [
    'โทรศัพท์มือถือ',
    'อุปกรณ์เสริมมือถือ',
    'อุปกรณ์ไอที',
    'เสื้อผ้า',
    'กระเป๋า / รองเท้า',
    'เครื่องสำอาง / สกินแคร์',
    'อาหารแห้ง / ขนม',
    'อาหารเสริม',
    'ของใช้ในบ้าน',
    'อะไหล่รถยนต์',
    'อื่นๆ',
] as const

function SelectChevron() {
    return (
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
    )
}

export function BoxSizeModal({
    open,
    onClose,
    onSelect,
    initialItems,
    initialTotal,
}: {
    open: boolean
    onClose: () => void
    onSelect: (width: number, length: number, height: number, label: string) => void
    initialItems?: ExpressSizeItem[]
    initialTotal?: number
}) {
    const [search, setSearch] = useState('')
    const [page, setPage] = useState(1)
    const [total, setTotal] = useState(initialTotal ?? 0)
    const [items, setItems] = useState<ExpressSizeItem[]>(initialItems ?? [])
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        if (!open) return
        if (page === 1 && !search.trim() && initialItems && initialItems.length > 0) {
            setItems(initialItems)
            setTotal(initialTotal ?? initialItems.length)
            setError(null)
            setLoading(false)
            return
        }
        let cancelled = false
        async function load() {
            setLoading(true)
            setError(null)
            try {
                const res = await fetch('/api/mysave/express-size/list', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify({
                        pageIndex: page,
                        pageSize: 10,
                        total,
                        sizeDescribe: search.trim(),
                    }),
                })
                const json = (await res.json()) as ExpressSizeListResult
                if (cancelled) return
                if (json.code === 200 && json.data) {
                    setItems(json.data.records ?? [])
                    setTotal(json.data.total ?? 0)
                } else {
                    setError(json.msg || 'ไม่สามารถโหลดขนาดกล่องได้')
                }
            } catch {
                if (!cancelled) setError('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้')
            } finally {
                if (!cancelled) setLoading(false)
            }
        }
        void load()
        return () => {
            cancelled = true
        }
    }, [open, page, search, initialItems, initialTotal])

    if (!open) return null

    const totalPages = Math.max(1, Math.ceil(total / 10))

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
            <div className="flex w-full max-w-lg flex-col rounded-2xl border border-[#DCE9E7] bg-white shadow-xl">
                <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                    <div>
                        <h3 className="text-base font-bold text-slate-900">เลือกขนาดกล่องในระบบ</h3>
                        <p className="text-xs text-slate-500">คลิกเลือกรายการเพื่อกรอก กว้าง × ยาว × สูง อัตโนมัติ</p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                        ✕
                    </button>
                </div>

                <div className="border-b border-slate-100 px-5 py-3">
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => {
                            setSearch(e.target.value)
                            setPage(1)
                        }}
                        placeholder="ค้นหาชื่อขนาดกล่อง เช่น 0, A, B, M..."
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-800 outline-none focus:border-[#168579] focus:bg-white"
                    />
                </div>

                <div className="h-87 overflow-y-auto p-4">
                    {loading ? (
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" aria-label="กำลังโหลดขนาดกล่อง">
                            {Array.from({ length: 10 }).map((_, idx) => (
                                <div
                                    key={idx}
                                    className="flex h-14.5 items-center justify-between rounded-xl border border-slate-100 bg-slate-50/80 px-3.5 py-2.5"
                                >
                                    <div className="space-y-1.5">
                                        <div className="h-3.5 w-16 rounded bg-slate-200 motion-safe:animate-pulse" />
                                        <div className="h-3 w-24 rounded bg-slate-100 motion-safe:animate-pulse" />
                                    </div>
                                    <div className="h-6 w-11 rounded-lg bg-slate-200 motion-safe:animate-pulse" />
                                </div>
                            ))}
                        </div>
                    ) : error ? (
                        <div className="flex h-full items-center justify-center">
                            <div className="rounded-xl bg-rose-50 px-4 py-3 text-center text-sm text-rose-600">
                                {error}
                            </div>
                        </div>
                    ) : items.length === 0 ? (
                        <div className="flex h-full items-center justify-center text-sm text-slate-500">
                            ไม่พบขนาดกล่องที่ค้นหา
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {items.map((item) => {
                                const parts = (item.actualSize || item.exhibitionSize || '')
                                    .split('*')
                                    .map((v) => Number(v.trim()))
                                const valid = parts.length === 3 && parts.every((n) => Number.isFinite(n) && n > 0)
                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        disabled={!valid}
                                        onClick={() => {
                                            if (valid) {
                                                onSelect(parts[0], parts[1], parts[2], item.sizeDescribe)
                                                onClose()
                                            }
                                        }}
                                        className="flex h-14.5 items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left transition hover:border-[#168579] hover:bg-[#F4F8F7] disabled:opacity-50"
                                    >
                                        <div className="min-w-0 pr-2">
                                            <div className="truncate text-sm font-bold text-slate-900">
                                                {item.sizeDescribe || '-'}
                                            </div>
                                            <div className="text-xs tabular-nums text-slate-500">
                                                {item.exhibitionSize} ซม.
                                            </div>
                                        </div>
                                        <span className="shrink-0 rounded-lg bg-[#E5F3F0] px-2 py-1 text-xs font-semibold text-[#168579]">
                                            เลือก
                                        </span>
                                    </button>
                                )
                            })}
                        </div>
                    )}
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-600">
                    <span>ทั้งหมด {total} รายการ</span>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            disabled={loading || page <= 1}
                            onClick={() => setPage((p) => Math.max(1, p - 1))}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 hover:bg-slate-50 disabled:opacity-40"
                        >
                            ก่อนหน้า
                        </button>
                        <span className="tabular-nums">
                            {page} / {totalPages}
                        </span>
                        <button
                            type="button"
                            disabled={loading || page >= totalPages}
                            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 hover:bg-slate-50 disabled:opacity-40"
                        >
                            ถัดไป
                        </button>
                    </div>
                </div>
            </div>
        </div>
    )
}

export function CodItemModal({
    open,
    onClose,
    item,
    categoryName,
    codAmount,
    parcelWeight,
    onSave,
}: {
    open: boolean
    onClose: () => void
    item: ParcelItemInput
    categoryName: string
    codAmount: number
    parcelWeight: number
    onSave: (updated: ParcelItemInput) => void
}) {
    const [name, setName] = useState(item.name || 'อื่นๆ')
    const [size, setSize] = useState(item.size || 'M')
    const [color, setColor] = useState(item.color || 'ดำ')
    const [count, setCount] = useState(String(item.count || '1'))

    useEffect(() => {
        if (!open) return
        setName(item.name || 'อื่นๆ')
        setSize(item.size || 'M')
        setColor(item.color || 'ดำ')
        setCount(String(item.count || '1'))
    }, [open, item])

    if (!open) return null

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault()
        onSave({
            name: name.trim() || 'อื่นๆ',
            category: categoryName,
            amount: String(codAmount),
            size,
            color: color.trim() || 'ดำ',
            weight: String(parcelWeight || 1),
            count: String(Math.max(1, Number(count) || 1)),
        })
        onClose()
    }

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
            <form
                onSubmit={handleSubmit}
                className="w-full max-w-md rounded-2xl border border-[#DCE9E7] bg-white shadow-xl"
            >
                <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                    <div>
                        <h3 className="text-base font-bold text-slate-900">ข้อมูลสินค้าสำหรับ COD</h3>
                        <p className="text-xs text-slate-500">จำเป็นต้องระบุเมื่อมียอดเก็บเงินปลายทาง</p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                        ✕
                    </button>
                </div>

                <div className="space-y-3.5 p-5 text-sm">
                    <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                            ชื่อสินค้า <span className="text-rose-500">*</span>
                        </label>
                        <input
                            type="text"
                            required
                            list="cod-product-names"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-[#168579]"
                        />
                        <datalist id="cod-product-names">
                            {COD_PRODUCT_NAMES.map((productName) => (
                                <option key={productName} value={productName} />
                            ))}
                        </datalist>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-700">
                                ประเภท (อัตโนมัติ)
                            </label>
                            <input
                                type="text"
                                readOnly
                                value={categoryName}
                                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-600"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-700">
                                ราคา (ตามยอด COD)
                            </label>
                            <input
                                type="text"
                                readOnly
                                value={codAmount}
                                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 tabular-nums text-slate-600"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-700">ขนาด</label>
                            <div className="relative">
                                <select
                                    value={size}
                                    onChange={(e) => setSize(e.target.value)}
                                    className="w-full cursor-pointer appearance-none rounded-xl border border-slate-200 bg-white py-2 pr-9 pl-3 outline-none focus:border-[#168579]"
                                >
                                    {ITEM_SIZES.map((s) => (
                                        <option key={s} value={s}>
                                            {s}
                                        </option>
                                    ))}
                                </select>
                                <SelectChevron />
                            </div>
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-700">สี</label>
                            <input
                                type="text"
                                required
                                value={color}
                                onChange={(e) => setColor(e.target.value)}
                                className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-[#168579]"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-700">
                                น้ำหนัก (กก.)
                            </label>
                            <input
                                type="text"
                                readOnly
                                value={parcelWeight}
                                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 tabular-nums text-slate-600"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-700">จำนวน</label>
                            <input
                                type="number"
                                min={1}
                                required
                                value={count}
                                onChange={(e) => setCount(e.target.value)}
                                className="w-full rounded-xl border border-slate-200 px-3 py-2 tabular-nums outline-none focus:border-[#168579]"
                            />
                        </div>
                    </div>
                </div>

                <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3.5">
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                    >
                        ยกเลิก
                    </button>
                    <button
                        type="submit"
                        className="rounded-xl bg-[#168579] px-4 py-2 text-sm font-semibold text-white hover:bg-[#126E65]"
                    >
                        บันทึกข้อมูลสินค้า
                    </button>
                </div>
            </form>
        </div>
    )
}

export function AgreementModal({
    title,
    html,
    onClose,
}: {
    title: string
    html: string
    onClose: () => void
}) {
    if (!html) return null
    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
            <div className="flex max-h-[80vh] w-full max-w-lg flex-col rounded-2xl border border-[#DCE9E7] bg-white shadow-xl">
                <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                    <h3 className="text-base font-bold text-slate-900">เงื่อนไขขนส่ง: {title}</h3>
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                        ✕
                    </button>
                </div>
                <div
                    className="prose prose-sm max-w-none overflow-y-auto p-5 text-sm leading-relaxed text-slate-700"
                    dangerouslySetInnerHTML={{ __html: html }}
                />
                <div className="flex justify-end border-t border-slate-100 px-5 py-3">
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-xl bg-[#168579] px-4 py-2 text-sm font-semibold text-white hover:bg-[#126E65]"
                    >
                        ปิด
                    </button>
                </div>
            </div>
        </div>
    )
}

export function RecallOrderModal({
    order,
    onClose,
    onSuccess,
}: {
    order: CashCounterOrderItem | null
    onClose: () => void
    onSuccess: () => void
}) {
    const [reason, setReason] = useState<CancelReason>(PACKAGE_CANCEL_REASONS[0])
    const [submitting, setSubmitting] = useState(false)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        if (order) {
            setReason(PACKAGE_CANCEL_REASONS[0])
            setError(null)
        }
    }, [order])

    if (!order) return null

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setSubmitting(true)
        setError(null)
        try {
            const res = await fetch('/api/mysave/package-cancel', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    pkgId: order.counterOrderId || order.id,
                    cancelReason: reason,
                }),
            })
            const json = (await res.json()) as PackageCancelResult
            if (json.code === 200 && json.data?.operateFalg !== false) {
                onSuccess()
                onClose()
            } else {
                setError(json.data?.operateErrorDesc || json.msg || 'ไม่สามารถเรียกคืนพัสดุได้')
            }
        } catch {
            setError('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้')
        } finally {
            setSubmitting(false)
        }
    }

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
            <form
                onSubmit={handleSubmit}
                className="w-full max-w-md rounded-2xl border border-[#DCE9E7] bg-white shadow-xl"
            >
                <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                    <div>
                        <h3 className="text-base font-bold text-slate-900">เรียกคืนพัสดุ</h3>
                        <p className="text-xs tabular-nums text-slate-500">
                            เลขพัสดุ: {order.expressPkgNum || '-'}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                        ✕
                    </button>
                </div>

                <div className="max-h-[60vh] space-y-2 overflow-y-auto p-5">
                    <p className="mb-2 text-xs font-semibold text-slate-700">เลือกเหตุผลการเรียกคืนพัสดุ:</p>
                    {PACKAGE_CANCEL_REASONS.map((r) => (
                        <label
                            key={r}
                            className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50"
                        >
                            <input
                                type="radio"
                                name="recall-reason"
                                checked={reason === r}
                                onChange={() => setReason(r)}
                                className="accent-[#168579]"
                            />
                            <span className="text-slate-700">{r}</span>
                        </label>
                    ))}
                    {error && (
                        <div className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-600">{error}</div>
                    )}
                </div>

                <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3.5">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={submitting}
                        className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                    >
                        ยกเลิก
                    </button>
                    <button
                        type="submit"
                        disabled={submitting}
                        className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                    >
                        {submitting ? 'กำลังดำเนินการ...' : 'ยืนยันเรียกคืนพัสดุ'}
                    </button>
                </div>
            </form>
        </div>
    )
}

export function OrderDetailModal({
    order,
    onClose,
}: {
    order: CashCounterOrderItem | null
    onClose: () => void
}) {
    const [pkgInfo, setPkgInfo] = useState<PackageInfoResult['data'] | null>(null)
    const [loading, setLoading] = useState(false)

    useEffect(() => {
        if (!order?.expressPkgNum) {
            setPkgInfo(null)
            return
        }
        let cancelled = false
        async function load() {
            setLoading(true)
            try {
                const res = await fetch(
                    `/api/mysave/package-info?expressPkgNum=${encodeURIComponent(order!.expressPkgNum)}`,
                    { credentials: 'include' },
                )
                const json = (await res.json()) as PackageInfoResult
                if (!cancelled && json.code === 200 && json.data) {
                    setPkgInfo(json.data)
                }
            } catch {
                // fallback to order data
            } finally {
                if (!cancelled) setLoading(false)
            }
        }
        void load()
        return () => {
            cancelled = true
        }
    }, [order])

    if (!order) return null

    const remoteFee = Number(pkgInfo?.userRemoteServiceFee ?? order.userRemoteServiceFee ?? 0)
    const fuelFee = Number(pkgInfo?.userFuelFee ?? order.userFuelFee ?? 0)
    const speedFee = Number(pkgInfo?.userSpeedFee ?? order.userSpeedFee ?? 0)
    const codFee =
        Number(pkgInfo?.userCodServiceFee ?? order.userCodServiceFee ?? 0) +
        Number(pkgInfo?.userCodServiceTaxFee ?? order.userCodServiceTaxFee ?? 0)
    const insuranceFee =
        Number(pkgInfo?.userInsureFee ?? order.userInsuranceFee ?? 0) +
        Number(order.userInsuranceTaxFee ?? 0)
    const freightFee = Number(pkgInfo?.userFrightFee ?? order.userFreightFee ?? 0)
    const totalUserPay = Number(pkgInfo?.userPayFee ?? order.userPayFee ?? 0)
    const totalAgentPay = Number(pkgInfo?.agentPayFee ?? order.agentPayFee ?? 0)
    const profit = pkgInfo?.rebateFee != null ? Number(pkgInfo.rebateFee) : totalUserPay - totalAgentPay

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
            <div className="flex max-h-[88vh] w-full max-w-2xl flex-col rounded-2xl border border-[#DCE9E7] bg-white shadow-xl">
                <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-bold text-slate-900">รายละเอียดออเดอร์</h3>
                            <span
                                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${order.payStatus === 2
                                        ? 'bg-emerald-50 text-emerald-700'
                                        : 'bg-amber-50 text-amber-700'
                                    }`}
                            >
                                {order.payStatus === 2 ? 'ชำระแล้ว' : 'รอชำระ'}
                            </span>
                            {remoteFee > 0 && (
                                <span className="rounded-full bg-orange-50 px-2 py-0.5 text-[11px] font-semibold text-orange-700">
                                    พื้นที่ห่างไกล
                                </span>
                            )}
                            {order.isSpeed && (
                                <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700">
                                    ส่งด่วน Speed
                                </span>
                            )}
                            {order.codAmount > 0 && (
                                <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700">
                                    COD
                                </span>
                            )}
                        </div>
                        <p className="mt-0.5 text-xs tabular-nums text-slate-500">
                            {order.expressName || order.expressCode} • {order.expressPkgNum || 'ยังไม่สร้างเลขพัสดุ'}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                        ✕
                    </button>
                </div>

                <div className="space-y-4 overflow-y-auto p-5 text-sm">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                            <div className="text-xs font-bold text-slate-500">ผู้ส่ง</div>
                            <div className="mt-1 font-semibold text-slate-900">{order.srcUserName}</div>
                            <div className="tabular-nums text-slate-600">{order.srcUserMobile}</div>
                            <div className="mt-1 text-xs text-slate-500">
                                {order.srcAddress} ต.{order.srcDistrict} อ.{order.srcCity} จ.{order.srcProvince}{' '}
                                {order.srcPostCode}
                            </div>
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                            <div className="text-xs font-bold text-slate-500">ผู้รับ</div>
                            <div className="mt-1 font-semibold text-slate-900">{order.recUserName}</div>
                            <div className="tabular-nums text-slate-600">{order.recUserMobile}</div>
                            <div className="mt-1 text-xs text-slate-500">
                                {order.recAddress} ต.{order.recDistrict} อ.{order.recCity} จ.{order.recProvince}{' '}
                                {order.recPostCode}
                            </div>
                        </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 p-3.5">
                        <div className="mb-2 text-xs font-bold text-slate-500">ข้อมูลพัสดุ & บริการเสริม</div>
                        <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs sm:grid-cols-3">
                            <div>
                                <span className="text-slate-500">ประเภท:</span>{' '}
                                <span className="font-semibold text-slate-800">{order.packageCategoryName || '-'}</span>
                            </div>
                            <div>
                                <span className="text-slate-500">น้ำหนัก:</span>{' '}
                                <span className="font-semibold tabular-nums text-slate-800">{order.weight} กก.</span>
                            </div>
                            <div>
                                <span className="text-slate-500">ขนาด:</span>{' '}
                                <span className="font-semibold tabular-nums text-slate-800">
                                    {order.width}×{order.length}×{order.height} ซม.
                                </span>
                            </div>
                            <div>
                                <span className="text-slate-500">ยอด COD:</span>{' '}
                                <span className="font-semibold tabular-nums text-slate-800">
                                    {order.codAmount > 0 ? `฿${order.codAmount.toFixed(2)}` : 'ไม่มี'}
                                </span>
                            </div>
                            <div>
                                <span className="text-slate-500">คุ้มครองพัสดุ:</span>{' '}
                                <span className="font-semibold tabular-nums text-slate-800">
                                    {order.insuranceAmount > 0 ? `฿${order.insuranceAmount.toFixed(2)}` : 'ไม่มี'}
                                </span>
                            </div>
                            <div>
                                <span className="text-slate-500">บริการส่งด่วน:</span>{' '}
                                <span className="font-semibold text-slate-800">
                                    {order.isSpeed ? 'ใช่ (Speed)' : 'ปกติ'}
                                </span>
                            </div>
                            {order.parcelDesc && (
                                <div className="col-span-2 sm:col-span-3">
                                    <span className="text-slate-500">หมายเหตุ:</span>{' '}
                                    <span className="font-medium text-slate-800">{order.parcelDesc}</span>
                                </div>
                            )}
                        </div>

                        {order.parcelItems && order.parcelItems.length > 0 && (
                            <div className="mt-2.5 border-t border-slate-100 pt-2.5 text-xs">
                                <div className="mb-1 font-semibold text-slate-600">รายการสินค้า (COD)</div>
                                <div className="space-y-1">
                                    {order.parcelItems.map((item, idx) => (
                                        <div key={`${item.name}-${idx}`} className="flex flex-wrap justify-between gap-2 text-slate-700">
                                            <span>
                                                {item.name} ({item.category}) · ขนาด {item.size} · สี {item.color}
                                            </span>
                                            <span className="tabular-nums font-medium">จำนวน {item.count} ชิ้น</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="rounded-xl border border-slate-200 p-3.5">
                        <div className="mb-2 text-xs font-bold text-slate-500">รายละเอียดค่าบริการ</div>
                        <div className="space-y-1.5 text-xs">
                            <div className="flex justify-between">
                                <span className="text-slate-600">ค่าขนส่งพื้นฐาน</span>
                                <span className="font-semibold tabular-nums text-slate-800">฿{freightFee.toFixed(2)}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className={remoteFee > 0 ? 'font-semibold text-orange-700' : 'text-slate-600'}>
                                    ค่าพื้นที่ห่างไกล
                                </span>
                                <span
                                    className={`font-semibold tabular-nums ${remoteFee > 0 ? 'text-orange-700' : 'text-slate-500'
                                        }`}
                                >
                                    {remoteFee > 0 ? `฿${remoteFee.toFixed(2)}` : '฿0.00 (ไม่อยู่ในพื้นที่ห่างไกล)'}
                                </span>
                            </div>
                            {fuelFee > 0 && (
                                <div className="flex justify-between">
                                    <span className="text-slate-600">ค่าน้ำมัน</span>
                                    <span className="font-semibold tabular-nums text-slate-800">฿{fuelFee.toFixed(2)}</span>
                                </div>
                            )}
                            {speedFee > 0 && (
                                <div className="flex justify-between">
                                    <span className="text-slate-600">ค่าบริการส่งด่วน (Speed)</span>
                                    <span className="font-semibold tabular-nums text-slate-800">฿{speedFee.toFixed(2)}</span>
                                </div>
                            )}
                            {(codFee > 0 || order.codAmount > 0) && (
                                <div className="flex justify-between">
                                    <span className="text-slate-600">ค่าธรรมเนียม COD (รวม VAT)</span>
                                    <span className="font-semibold tabular-nums text-slate-800">฿{codFee.toFixed(2)}</span>
                                </div>
                            )}
                            {(insuranceFee > 0 || order.insuranceAmount > 0) && (
                                <div className="flex justify-between">
                                    <span className="text-slate-600">ค่าประกันพัสดุ (รวม VAT)</span>
                                    <span className="font-semibold tabular-nums text-slate-800">฿{insuranceFee.toFixed(2)}</span>
                                </div>
                            )}
                            <div className="flex justify-between border-t border-slate-100 pt-2 text-sm font-bold">
                                <span className="text-slate-900">ยอดรวมสุทธิ</span>
                                <span className="tabular-nums text-[#168579]">฿{totalUserPay.toFixed(2)}</span>
                            </div>
                            {order.shopPrice != null && order.shopPrice > 0 && (
                                <div className="flex justify-between text-xs text-slate-600">
                                    <span>ราคาขายหน้าร้าน</span>
                                    <span className="font-semibold tabular-nums text-slate-800">
                                        ฿{Number(order.shopPrice).toFixed(2)}
                                    </span>
                                </div>
                            )}
                        </div>

                        {loading && <div className="mt-2 text-xs text-slate-400">กำลังโหลดข้อมูลบิลเพิ่มเติม...</div>}
                        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-100 pt-2 text-xs text-slate-500">
                            {pkgInfo?.outTradeNo && (
                                <span>
                                    เลขที่อ้างอิง: <span className="font-medium tabular-nums">{pkgInfo.outTradeNo}</span>
                                </span>
                            )}
                            <span>
                                ต้นทุนตัวแทน: <span className="font-medium tabular-nums">฿{totalAgentPay.toFixed(2)}</span>
                            </span>
                            <span>
                                กำไร:{' '}
                                <span className="font-medium tabular-nums text-emerald-700">
                                    ฿{profit.toFixed(2)}
                                </span>
                            </span>
                            <span>
                                สถานะพิมพ์:{' '}
                                <span className="font-medium text-slate-700">
                                    {order.printStatus === 1 ? 'พิมพ์แล้ว' : 'ยังไม่พิมพ์'}
                                </span>
                            </span>
                        </div>
                    </div>
                </div>

                <div className="flex justify-end border-t border-slate-100 px-5 py-3">
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-xl bg-[#168579] px-4 py-2 text-sm font-semibold text-white hover:bg-[#126E65]"
                    >
                        ปิด
                    </button>
                </div>
            </div>
        </div>
    )
}

export function MoreCatchersModal({
    open,
    onClose,
    onSelect,
}: {
    open: boolean
    onClose: () => void
    onSelect: (record: CashCounterListRecord) => void
}) {
    const [page, setPage] = useState(1)
    const [payStatusFilter, setPayStatusFilter] = useState<string>('')
    const [searchId, setSearchId] = useState('')
    const [records, setRecords] = useState<CashCounterListRecord[]>([])
    const [total, setTotal] = useState(0)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        if (!open) return
        let cancelled = false
        async function load() {
            setLoading(true)
            setError(null)
            try {
                const res = await fetch('/api/mysave/cashcounter/list', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify({
                        pageIndex: page,
                        pageSize: 10,
                        payStatus: payStatusFilter ? Number(payStatusFilter) : '',
                        cashCounterId: searchId.trim(),
                    }),
                })
                const json = (await res.json()) as CashCounterListResult
                if (cancelled) return
                if (json.code === 200 && json.data) {
                    setRecords(json.data.records ?? [])
                    setTotal(json.data.total ?? json.data.records?.length ?? 0)
                } else {
                    setError(json.msg || 'ไม่สามารถโหลดรายการ Catcher เพิ่มเติมได้')
                }
            } catch {
                if (!cancelled) setError('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้')
            } finally {
                if (!cancelled) setLoading(false)
            }
        }
        void load()
        return () => {
            cancelled = true
        }
    }, [open, page, payStatusFilter, searchId])

    if (!open) return null

    const totalPages = Math.max(1, Math.ceil(total / 10))

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
            <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl border border-[#DCE9E7] bg-white shadow-xl">
                <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                    <div>
                        <h3 className="text-base font-bold text-slate-900">รายการบิล (Catcher) ทั้งหมด</h3>
                        <p className="text-xs text-slate-500">เลือกบิลที่ต้องการเพื่อเปิดแสดงในช่องบิลอันดับที่ 4</p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                        ✕
                    </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-5 py-3">
                    <input
                        type="text"
                        value={searchId}
                        onChange={(e) => {
                            setSearchId(e.target.value)
                            setPage(1)
                        }}
                        placeholder="ค้นหาด้วยรหัส Catcher (ID)..."
                        className="min-w-45 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs tabular-nums outline-none focus:border-[#168579] focus:bg-white"
                    />
                    <div className="relative">
                        <select
                            value={payStatusFilter}
                            onChange={(e) => {
                                setPayStatusFilter(e.target.value)
                                setPage(1)
                            }}
                            className="cursor-pointer appearance-none rounded-xl border border-slate-200 bg-white py-2 pr-9 pl-3 text-xs outline-none focus:border-[#168579]"
                        >
                            <option value="">ทุกสถานะ</option>
                            <option value="1">รอชำระ</option>
                            <option value="2">ชำระแล้ว</option>
                        </select>
                        <SelectChevron />
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4">
                    {loading ? (
                        <div className="py-10 text-center text-sm text-slate-500">กำลังโหลดรายการบิล...</div>
                    ) : error ? (
                        <div className="rounded-xl bg-rose-50 p-4 text-center text-sm text-rose-600">{error}</div>
                    ) : records.length === 0 ? (
                        <div className="py-10 text-center text-sm text-slate-500">ไม่พบบิล Catcher</div>
                    ) : (
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                            {records.map((r) => {
                                const paid = r.payStatus === 2
                                const senderDisplay = (r.senderName || r.srcName || '').trim()
                                const phoneDisplay = (r.senderMobile || r.srcPhone || '').trim()
                                return (
                                    <button
                                        key={r.id}
                                        type="button"
                                        onClick={() => {
                                            onSelect(r)
                                            onClose()
                                        }}
                                        className="flex flex-col gap-1.5 rounded-xl border border-slate-200 bg-white p-3 text-left transition hover:border-[#168579] hover:bg-[#F4F8F7]"
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-xs font-bold text-slate-900">
                                                No.{r.cashIndex}
                                            </span>
                                            <span
                                                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${paid
                                                        ? 'bg-emerald-100 text-emerald-700'
                                                        : 'bg-amber-100 text-amber-700'
                                                    }`}
                                            >
                                                {paid ? 'ชำระแล้ว' : 'รอชำระ'}
                                            </span>
                                        </div>
                                        <div className="truncate text-xs font-medium text-slate-800">
                                            {senderDisplay || 'ยังไม่ระบุผู้ส่ง'}
                                            {phoneDisplay ? ` (${phoneDisplay})` : ''}
                                        </div>
                                        <div className="flex items-center justify-between text-[11px] tabular-nums text-slate-500">
                                            <span>ID: {r.id}</span>
                                            <span>{r.createTime}</span>
                                        </div>
                                    </button>
                                )
                            })}
                        </div>
                    )}
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-600">
                    <span>หน้า {page} / {totalPages}</span>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            disabled={page <= 1}
                            onClick={() => setPage((p) => Math.max(1, p - 1))}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 hover:bg-slate-50 disabled:opacity-40"
                        >
                            ก่อนหน้า
                        </button>
                        <button
                            type="button"
                            disabled={page >= totalPages || records.length < 10}
                            onClick={() => setPage((p) => p + 1)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 hover:bg-slate-50 disabled:opacity-40"
                        >
                            ถัดไป
                        </button>
                    </div>
                </div>
            </div>
        </div>
    )
}

export function CodAccountModal({
    open,
    carrierName,
    codAmount,
    accounts,
    onClose,
    onConfirm,
}: {
    open: boolean
    carrierName: string
    codAmount: number
    accounts: CodInfoItem[]
    onClose: () => void
    onConfirm: (account: CodInfoItem) => void
}) {
    const [selectedId, setSelectedId] = useState<string>(accounts[0]?.id ?? '')

    useEffect(() => {
        if (!open) return
        setSelectedId(accounts[0]?.id ?? '')
    }, [open, accounts])

    if (!open) return null

    const selectedAccount = accounts.find((a) => a.id === selectedId) ?? accounts[0]

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault()
        if (!selectedAccount) return
        onConfirm(selectedAccount)
    }

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
            <form
                onSubmit={handleSubmit}
                className="w-full max-w-md rounded-2xl border border-[#DCE9E7] bg-white shadow-xl"
            >
                <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                    <div>
                        <h3 className="text-base font-bold text-slate-900">เลือกบัญชีรับเงิน COD</h3>
                        <p className="text-xs text-slate-500">
                            ขนส่ง {carrierName} · ยอดเก็บเงินปลายทาง {codAmount.toLocaleString('th-TH')} บาท
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                        ✕
                    </button>
                </div>

                <div className="max-h-[60vh] space-y-2.5 overflow-y-auto p-5">
                    {accounts.map((account) => {
                        const checked = selectedAccount?.id === account.id
                        return (
                            <label
                                key={account.id}
                                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition ${checked
                                        ? 'border-[#168579] bg-[#F2FBF9] ring-2 ring-[#168579]/15'
                                        : 'border-slate-200 bg-white hover:border-slate-300'
                                    }`}
                            >
                                <input
                                    type="radio"
                                    name="cod-account"
                                    value={account.id}
                                    checked={checked}
                                    onChange={() => setSelectedId(account.id)}
                                    className="mt-0.5 size-4 accent-[#168579]"
                                />
                                <div className="min-w-0 flex-1 text-xs">
                                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                                        <span className="text-sm font-bold text-slate-900">
                                            {account.name || 'ไม่ระบุชื่อบัญชี'}
                                        </span>
                                        {account.transferDays != null && (
                                            <span className="rounded-full bg-[#E6F4F2] px-2 py-0.5 text-[11px] font-semibold text-[#168579]">
                                                โอนใน {account.transferDays} วัน
                                            </span>
                                        )}
                                    </div>
                                    <div className="mt-1 space-y-0.5 text-slate-600">
                                        <div>
                                            เลขบัญชี:{' '}
                                            <span className="font-semibold tabular-nums text-slate-800">
                                                {account.bankAccountNo || '-'}
                                            </span>
                                        </div>
                                        <div>
                                            เบอร์โทร:{' '}
                                            <span className="tabular-nums text-slate-700">
                                                {account.mobile || '-'}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </label>
                        )
                    })}
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3.5">
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                    >
                        ยกเลิก
                    </button>
                    <button
                        type="submit"
                        disabled={!selectedAccount}
                        className="rounded-xl bg-[#168579] px-4 py-2 text-xs font-semibold text-white hover:bg-[#126E65] disabled:opacity-50"
                    >
                        ยืนยันบัญชีนี้
                    </button>
                </div>
            </form>
        </div>
    )
}

export function ConfirmModal({
    open,
    title,
    description,
    confirmLabel = 'ยืนยัน',
    cancelLabel = 'ยกเลิก',
    tone = 'primary',
    loading = false,
    onClose,
    onConfirm,
}: {
    open: boolean
    title: string
    description: string
    confirmLabel?: string
    cancelLabel?: string
    tone?: 'primary' | 'danger'
    loading?: boolean
    onClose: () => void
    onConfirm: () => void
}) {
    if (!open) return null

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
            <div className="w-full max-w-sm rounded-2xl border border-[#DCE9E7] bg-white shadow-xl">
                <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
                    <div className="flex items-start gap-3">
                        <span
                            className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full ${tone === 'danger'
                                    ? 'bg-rose-50 text-rose-600'
                                    : 'bg-[#E6F4F2] text-[#168579]'
                                }`}
                            aria-hidden="true"
                        >
                            {tone === 'danger' ? (
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-4">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
                                </svg>
                            ) : (
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-4">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
                                </svg>
                            )}
                        </span>
                        <div>
                            <h3 className="text-base font-bold text-slate-900">{title}</h3>
                            <p className="mt-1 text-xs leading-relaxed text-slate-600">{description}</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        disabled={loading}
                        onClick={onClose}
                        className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
                    >
                        ✕
                    </button>
                </div>

                <div className="flex items-center justify-end gap-2 px-5 py-3.5">
                    <button
                        type="button"
                        disabled={loading}
                        onClick={onClose}
                        className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                    >
                        {cancelLabel}
                    </button>
                    <button
                        type="button"
                        disabled={loading}
                        onClick={onConfirm}
                        className={`rounded-xl px-4 py-2 text-xs font-semibold text-white transition disabled:opacity-50 ${tone === 'danger'
                                ? 'bg-rose-600 hover:bg-rose-700'
                                : 'bg-[#168579] hover:bg-[#126E65]'
                            }`}
                    >
                        {loading ? 'กำลังดำเนินการ...' : confirmLabel}
                    </button>
                </div>
            </div>
        </div>
    )
}
