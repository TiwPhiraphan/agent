import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import session from '../../lib/session'
import type { Result as RechargeCheckResult } from '../../worker/types/mysave/recharge-check'
import type {
    Payload as RechargeListPayload,
    Result as RechargeListResult,
} from '../../worker/types/mysave/recharge-list'
import { useInfo } from '../hooks/useInfo'
import { formatBalance } from '../lib/format'

type TopUpModalProps = {
    open: boolean
    onClose: () => void
}

type RechargeRecord = RechargeListResult['data']['records'][number]
type ModalStep = 'select' | 'qr' | 'expired' | 'success'

const PRESET_AMOUNTS = [100, 500, 1000, 5000] as const
const MIN_AMOUNT = 5
const PAGE_SIZE = 5
const QR_EXPIRE_SECONDS = 60

function getStatusBadge(payStatus: number) {
    if (payStatus === 1) {
        return {
            label: 'สำเร็จ',
            className: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20',
        }
    }
    if (payStatus === 0) {
        return {
            label: 'รอชำระ',
            className: 'bg-amber-50 text-amber-700 ring-1 ring-amber-600/20',
        }
    }
    return {
        label: 'ไม่สำเร็จ',
        className: 'bg-rose-50 text-rose-700 ring-1 ring-rose-600/20',
    }
}

export default function TopUpModal({ open, onClose }: TopUpModalProps) {
    if (!open) return null
    return <TopUpDialog onClose={onClose} />
}

function TopUpDialog({ onClose }: { onClose: () => void }) {
    const navigate = useNavigate()
    const { info, fetchInfo, deleteInfo } = useInfo()

    const [step, setStep] = useState<ModalStep>('select')
    const [amountInput, setAmountInput] = useState('100')
    const [couponId, setCouponId] = useState('')
    const [amountError, setAmountError] = useState<string | null>(null)

    const [qrUrl, setQrUrl] = useState<string | null>(null)
    const [qrLoading, setQrLoading] = useState(false)
    const [qrError, setQrError] = useState<string | null>(null)
    const [activeAmount, setActiveAmount] = useState<number | null>(null)
    const [qrExpiresAt, setQrExpiresAt] = useState<number | null>(null)
    const [secondsLeft, setSecondsLeft] = useState(QR_EXPIRE_SECONDS)
    const [expectedRefNo, setExpectedRefNo] = useState<string | null>(null)
    const [previousTopRefNo, setPreviousTopRefNo] = useState<string | null>(null)

    const [checking, setChecking] = useState(false)
    const [checkMessage, setCheckMessage] = useState<string | null>(null)
    const [paidResult, setPaidResult] = useState<{ refNo: string; amount?: number } | null>(null)

    const [records, setRecords] = useState<RechargeRecord[]>([])
    const [pageIndex, setPageIndex] = useState(1)
    const [totalPages, setTotalPages] = useState(1)
    const [totalRecords, setTotalRecords] = useState(0)
    const [listLoading, setListLoading] = useState(true)
    const [listError, setListError] = useState<string | null>(null)

    const qrUrlRef = useRef<string | null>(null)
    const checkingRef = useRef(false)

    const revokeQrUrl = useCallback(() => {
        if (qrUrlRef.current) {
            URL.revokeObjectURL(qrUrlRef.current)
            qrUrlRef.current = null
        }
        setQrUrl(null)
    }, [])

    const handleUnauthorized = useCallback(() => {
        deleteInfo()
        onClose()
        navigate('/login', { replace: true })
    }, [deleteInfo, navigate, onClose])

    const applyRechargeListResult = useCallback(
        (result: RechargeListResult | { code: number; msg: string; data: null }, targetPage: number): RechargeRecord[] | null => {
            if (result.code === 401 || result.code === 403) {
                handleUnauthorized()
                return null
            }
            if (result.code !== 200 || !result.data) {
                setListError(result.msg || 'ไม่สามารถโหลดรายการเติมเงินได้')
                return null
            }
            setListError(null)
            setRecords(result.data.records ?? [])
            setPageIndex(result.data.current || targetPage)
            setTotalPages(Math.max(1, result.data.pages || 1))
            setTotalRecords(result.data.total ?? 0)
            return result.data.records ?? []
        },
        [handleUnauthorized],
    )

    const loadRechargeList = useCallback(
        async (targetPage = 1): Promise<RechargeRecord[] | null> => {
            setListLoading(true)
            setListError(null)
            try {
                const client = new session.init()
                const result = await client.fetch<RechargeListPayload, RechargeListResult>(
                    'POST',
                    '/api/mysave/recharge-list',
                    {
                        pageIndex: targetPage,
                        pageSize: PAGE_SIZE,
                    },
                )
                return applyRechargeListResult(result, targetPage)
            } finally {
                setListLoading(false)
            }
        },
        [applyRechargeListResult],
    )

    const checkPayment = useCallback(
        async (options?: { silent?: boolean }) => {
            if (checkingRef.current) return
            checkingRef.current = true
            if (!options?.silent) {
                setChecking(true)
                setCheckMessage(null)
            }
            try {
                const client = new session.init()
                const result = await client.fetch<undefined, RechargeCheckResult>(
                    'GET',
                    '/api/mysave/recharge-check',
                )
                if (result.code === 401 || result.code === 403) {
                    handleUnauthorized()
                    return
                }
                if (result.code !== 200 || !result.data) {
                    if (!options?.silent) {
                        setCheckMessage(result.msg || 'ไม่สามารถตรวจสอบสถานะการชำระเงินได้')
                    }
                    return
                }

                const data = result.data
                const isPaid = data.resultCode === '00' && data.txn?.status === 'S'
                const matchesExpected = expectedRefNo
                    ? data.refNo === expectedRefNo
                    : previousTopRefNo
                      ? data.refNo !== previousTopRefNo
                      : true

                if (isPaid && matchesExpected) {
                    revokeQrUrl()
                    setQrExpiresAt(null)
                    setPaidResult({
                        refNo: data.refNo,
                        amount: data.txn?.amount ?? activeAmount ?? undefined,
                    })
                    setStep('success')
                    setCheckMessage(null)
                    void fetchInfo(true)
                    void loadRechargeList(1)
                    return
                }

                if (!options?.silent) {
                    setCheckMessage('ยังไม่ได้รับยอดชำระ กรุณาสแกนจ่ายแล้วลองตรวจสอบอีกครั้ง')
                }
            } finally {
                checkingRef.current = false
                if (!options?.silent) {
                    setChecking(false)
                }
            }
        },
        [
            activeAmount,
            expectedRefNo,
            fetchInfo,
            handleUnauthorized,
            loadRechargeList,
            previousTopRefNo,
            revokeQrUrl,
        ],
    )

    useEffect(() => {
        let cancelled = false
        async function fetchInitialList() {
            const client = new session.init()
            const result = await client.fetch<RechargeListPayload, RechargeListResult>(
                'POST',
                '/api/mysave/recharge-list',
                {
                    pageIndex: 1,
                    pageSize: PAGE_SIZE,
                },
            )
            if (cancelled) return
            applyRechargeListResult(result, 1)
            setListLoading(false)
        }
        void fetchInitialList()
        return () => {
            cancelled = true
        }
    }, [applyRechargeListResult])

    useEffect(() => {
        function handleKeyDown(event: KeyboardEvent) {
            if (event.key === 'Escape') {
                onClose()
            }
        }
        window.addEventListener('keydown', handleKeyDown)
        return () => window.removeEventListener('keydown', handleKeyDown)
    }, [onClose])

    useEffect(() => {
        const html = document.documentElement
        const body = document.body
        const prevHtmlOverflow = html.style.overflow
        const prevBodyOverflow = body.style.overflow
        const prevBodyPaddingRight = body.style.paddingRight

        const scrollbarWidth = window.innerWidth - html.clientWidth
        html.style.overflow = 'hidden'
        body.style.overflow = 'hidden'
        if (scrollbarWidth > 0) {
            body.style.paddingRight = `${scrollbarWidth}px`
        }

        return () => {
            html.style.overflow = prevHtmlOverflow
            body.style.overflow = prevBodyOverflow
            body.style.paddingRight = prevBodyPaddingRight
        }
    }, [])

    useEffect(() => {
        if (step !== 'qr' || !qrExpiresAt) return
        const timer = window.setInterval(() => {
            const remaining = Math.max(0, Math.ceil((qrExpiresAt - Date.now()) / 1000))
            setSecondsLeft(remaining)
            if (remaining <= 0) {
                window.clearInterval(timer)
                revokeQrUrl()
                setQrExpiresAt(null)
                setStep('expired')
                setCheckMessage(null)
            }
        }, 250)
        return () => window.clearInterval(timer)
    }, [step, qrExpiresAt, revokeQrUrl])

    useEffect(() => {
        if (step !== 'qr') return
        const timer = window.setInterval(() => {
            void checkPayment({ silent: true })
        }, 4000)
        return () => window.clearInterval(timer)
    }, [step, checkPayment])

    useEffect(() => {
        return () => {
            if (qrUrlRef.current) {
                URL.revokeObjectURL(qrUrlRef.current)
            }
        }
    }, [])

    const parsedAmount = Number(amountInput)
    const isAmountValid =
        amountInput.trim() !== '' && Number.isFinite(parsedAmount) && parsedAmount >= MIN_AMOUNT

    async function handleGenerateQr(overrideAmount?: number) {
        if (qrLoading) return
        const targetAmount = overrideAmount ?? parsedAmount
        if (!Number.isFinite(targetAmount) || targetAmount < MIN_AMOUNT) {
            setAmountError(`กรุณาระบุจำนวนเงินขั้นต่ำ ${MIN_AMOUNT} บาท`)
            return
        }

        setAmountError(null)
        setQrError(null)
        setCheckMessage(null)
        setQrLoading(true)

        const topBefore = records[0]?.refNo ?? null
        setPreviousTopRefNo(topBefore)
        setExpectedRefNo(null)

        try {
            const params = new URLSearchParams({ amount: String(targetAmount) })
            const trimmedCoupon = couponId.trim()
            if (trimmedCoupon) {
                params.set('couponId', trimmedCoupon)
            }
            const response = await fetch(`/api/mysave/recharge-qr?${params.toString()}`, {
                method: 'GET',
                credentials: 'include',
            })

            const contentType = response.headers.get('content-type') ?? ''
            if (!response.ok || contentType.includes('application/json')) {
                const json = (await response.json().catch(() => null)) as {
                    code?: number
                    msg?: string
                } | null
                if (response.status === 401 || json?.code === 401) {
                    handleUnauthorized()
                    return
                }
                setQrError(json?.msg || 'ไม่สามารถสร้าง QR Code ได้')
                return
            }

            const blob = await response.blob()
            revokeQrUrl()
            const nextUrl = URL.createObjectURL(blob)
            qrUrlRef.current = nextUrl
            setQrUrl(nextUrl)
            setActiveAmount(targetAmount)
            setSecondsLeft(QR_EXPIRE_SECONDS)
            setQrExpiresAt(Date.now() + QR_EXPIRE_SECONDS * 1000)
            setStep('qr')

            const updatedRecords = await loadRechargeList(1)
            const newestRefNo = updatedRecords?.[0]?.refNo ?? null
            if (newestRefNo && newestRefNo !== topBefore) {
                setExpectedRefNo(newestRefNo)
            }
        } catch (error) {
            setQrError(error instanceof Error ? error.message : 'ไม่สามารถสร้าง QR Code ได้')
        } finally {
            setQrLoading(false)
        }
    }

    function handleBackToSelect() {
        revokeQrUrl()
        setQrExpiresAt(null)
        setSecondsLeft(QR_EXPIRE_SECONDS)
        setQrError(null)
        setCheckMessage(null)
        setPaidResult(null)
        setExpectedRefNo(null)
        setStep('select')
    }

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-3 backdrop-blur-[2px] sm:p-4"
            onClick={onClose}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="topup-modal-title"
                className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
                onClick={(event) => event.stopPropagation()}
            >
                <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 sm:px-6">
                    <div>
                        <h2 id="topup-modal-title" className="text-lg font-bold text-slate-900">
                            เติมเงินเข้าบัญชี
                        </h2>
                        <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
                            รหัสร้านค้า <span className="font-semibold tabular-nums text-slate-700">{info?.agentCode || '-'}</span>
                            <span className="mx-2 text-slate-300">|</span>
                            คงเหลือ{' '}
                            <span className="font-bold tabular-nums text-brand-700">
                                ฿{formatBalance(info?.balance)}
                            </span>
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="ปิดหน้าต่าง"
                        className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:outline-hidden"
                    >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-5">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>

                <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-6">
                    {step === 'select' ? (
                        <div className="space-y-4">
                            <div>
                                <div className="mb-2 text-xs font-semibold text-slate-700">
                                    เลือกจำนวนเงิน
                                </div>
                                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                                    {PRESET_AMOUNTS.map((preset) => {
                                        const selected = parsedAmount === preset
                                        return (
                                            <button
                                                key={preset}
                                                type="button"
                                                onClick={() => {
                                                    setAmountInput(String(preset))
                                                    setAmountError(null)
                                                    setQrError(null)
                                                }}
                                                className={`h-11 cursor-pointer rounded-xl border text-sm font-bold tabular-nums transition ${
                                                    selected
                                                        ? 'border-brand-600 bg-brand-600/10 text-brand-700 ring-2 ring-brand-600/20'
                                                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                                                }`}
                                            >
                                                ฿{preset.toLocaleString('th-TH')}
                                            </button>
                                        )
                                    })}
                                </div>
                            </div>

                            <div>
                                <label
                                    htmlFor="topup-custom-amount"
                                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                                >
                                    หรือระบุจำนวนเงินเอง (ขั้นต่ำ {MIN_AMOUNT} บาท)
                                </label>
                                <div className="relative">
                                    <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-sm font-semibold text-slate-400">
                                        ฿
                                    </span>
                                    <input
                                        id="topup-custom-amount"
                                        type="number"
                                        min={MIN_AMOUNT}
                                        step="any"
                                        inputMode="decimal"
                                        value={amountInput}
                                        onChange={(event) => {
                                            setAmountInput(event.target.value)
                                            setAmountError(null)
                                            setQrError(null)
                                        }}
                                        placeholder={`ขั้นต่ำ ${MIN_AMOUNT} บาท`}
                                        className="h-11 w-full rounded-xl border border-slate-200 bg-surface-input pl-8 pr-4 text-sm font-semibold tabular-nums text-slate-900 placeholder:font-normal placeholder:text-slate-400 outline-hidden transition focus:border-brand-600 focus:bg-white focus:ring-4 focus:ring-brand-600/15"
                                    />
                                </div>
                                {amountError ? (
                                    <p className="mt-1.5 text-xs font-medium text-rose-600">
                                        {amountError}
                                    </p>
                                ) : null}
                            </div>

                            <div>
                                <label
                                    htmlFor="topup-coupon-id"
                                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                                >
                                    รหัสคูปอง (ถ้ามี)
                                </label>
                                <input
                                    id="topup-coupon-id"
                                    type="text"
                                    value={couponId}
                                    onChange={(event) => {
                                        setCouponId(event.target.value)
                                        setQrError(null)
                                    }}
                                    placeholder="กรอกรหัสคูปอง (ถ้ามี)"
                                    className="h-11 w-full rounded-xl border border-slate-200 bg-surface-input px-3.5 text-sm text-slate-900 placeholder:text-slate-400 outline-hidden transition focus:border-brand-600 focus:bg-white focus:ring-4 focus:ring-brand-600/15"
                                />
                            </div>

                            {qrError ? (
                                <div
                                    role="alert"
                                    className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
                                >
                                    {qrError}
                                </div>
                            ) : null}

                            <button
                                type="button"
                                onClick={() => void handleGenerateQr()}
                                disabled={qrLoading}
                                className="flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-brand-600 px-5 text-sm font-semibold text-white transition hover:bg-brand-700 focus-visible:ring-4 focus-visible:ring-brand-600/25 focus-visible:outline-hidden disabled:cursor-not-allowed disabled:opacity-65"
                            >
                                {qrLoading ? (
                                    <>
                                        <span className="size-4 animate-spin rounded-full border-2 border-white/35 border-t-white" />
                                        <span>กำลังสร้าง QR Code...</span>
                                    </>
                                ) : (
                                    <span>
                                        สร้าง QR Code ชำระเงิน{' '}
                                        {isAmountValid ? `(฿${formatBalance(parsedAmount)})` : ''}
                                    </span>
                                )}
                            </button>
                        </div>
                    ) : null}

                    {step === 'qr' ? (
                        <div className="rounded-2xl border border-slate-200 bg-surface-app p-5 text-center">
                            <div className="text-xs font-medium text-slate-500">
                                สแกน QR Code เพื่อเติมเงินจำนวน
                            </div>
                            <div className="mt-1 text-2xl font-bold tabular-nums text-brand-700">
                                ฿{formatBalance(activeAmount)}
                            </div>

                            {qrUrl ? (
                                <div className="mx-auto mt-4 inline-flex rounded-2xl border border-slate-200 bg-white p-3">
                                    <img
                                        src={qrUrl}
                                        alt="QR Code สำหรับเติมเงิน"
                                        className="size-52 object-contain sm:size-56"
                                    />
                                </div>
                            ) : null}

                            <div className="mt-3 flex flex-col items-center gap-1.5">
                                <div
                                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold tabular-nums ${
                                        secondsLeft <= 15
                                            ? 'bg-rose-50 text-rose-700 ring-1 ring-rose-600/20'
                                            : 'bg-white text-slate-700 ring-1 ring-slate-200'
                                    }`}
                                >
                                    <span>QR หมดอายุใน {secondsLeft} วินาที</span>
                                </div>
                                <div className="flex items-center justify-center gap-2 text-xs text-slate-500">
                                    <span className="size-2 animate-pulse rounded-full bg-brand-600" />
                                    <span>กำลังรอการชำระเงิน (ตรวจสอบอัตโนมัติทุก 4 วินาที)</span>
                                </div>
                            </div>

                            {checkMessage ? (
                                <div className="mx-auto mt-3 max-w-md rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-800">
                                    {checkMessage}
                                </div>
                            ) : null}

                            <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
                                <button
                                    type="button"
                                    onClick={() => void checkPayment()}
                                    disabled={checking}
                                    className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl bg-brand-600 px-5 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-65"
                                >
                                    {checking ? (
                                        <>
                                            <span className="size-4 animate-spin rounded-full border-2 border-white/35 border-t-white" />
                                            <span>กำลังตรวจสอบ...</span>
                                        </>
                                    ) : (
                                        <span>ตรวจสอบการชำระเงิน</span>
                                    )}
                                </button>
                                <button
                                    type="button"
                                    onClick={handleBackToSelect}
                                    className="inline-flex h-10 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                                >
                                    เปลี่ยนจำนวนเงิน
                                </button>
                            </div>
                        </div>
                    ) : null}

                    {step === 'expired' ? (
                        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-6 text-center">
                            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-6">
                                    <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
                                    />
                                </svg>
                            </div>
                            <h3 className="mt-3 text-lg font-bold text-amber-950">
                                QR Code หมดอายุแล้ว
                            </h3>
                            <p className="mt-1 text-sm text-amber-800">
                                เกินระยะเวลา {QR_EXPIRE_SECONDS} วินาทีสำหรับยอด{' '}
                                <span className="font-bold tabular-nums">
                                    ฿{formatBalance(activeAmount)}
                                </span>{' '}
                                กรุณาสร้าง QR Code ใหม่
                            </p>

                            {qrError ? (
                                <div
                                    role="alert"
                                    className="mx-auto mt-3 max-w-md rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700"
                                >
                                    {qrError}
                                </div>
                            ) : null}

                            {checkMessage ? (
                                <div className="mx-auto mt-3 max-w-md rounded-xl border border-amber-300 bg-white px-3.5 py-2 text-xs font-medium text-amber-900">
                                    {checkMessage}
                                </div>
                            ) : null}

                            <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
                                <button
                                    type="button"
                                    onClick={() => void handleGenerateQr(activeAmount ?? undefined)}
                                    disabled={qrLoading}
                                    className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl bg-brand-600 px-5 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-65"
                                >
                                    {qrLoading ? (
                                        <>
                                            <span className="size-4 animate-spin rounded-full border-2 border-white/35 border-t-white" />
                                            <span>กำลังสร้าง QR ใหม่...</span>
                                        </>
                                    ) : (
                                        <span>สร้าง QR Code ใหม่</span>
                                    )}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => void checkPayment()}
                                    disabled={checking}
                                    className="inline-flex h-10 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-65"
                                >
                                    {checking ? 'กำลังตรวจสอบ...' : 'ตรวจสอบการชำระเงิน'}
                                </button>
                                <button
                                    type="button"
                                    onClick={handleBackToSelect}
                                    className="inline-flex h-10 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                                >
                                    เปลี่ยนจำนวนเงิน
                                </button>
                            </div>
                        </div>
                    ) : null}

                    {step === 'success' ? (
                        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 text-center">
                            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="size-6">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                                </svg>
                            </div>
                            <h3 className="mt-3 text-lg font-bold text-emerald-900">
                                เติมเงินสำเร็จ
                            </h3>
                            <p className="mt-1 text-sm text-emerald-800">
                                ยอดเงิน{' '}
                                <span className="font-bold tabular-nums">
                                    ฿{formatBalance(paidResult?.amount ?? activeAmount)}
                                </span>{' '}
                                ถูกเพิ่มเข้าบัญชีเรียบร้อยแล้ว
                            </p>
                            {paidResult?.refNo ? (
                                <p className="mt-1 text-xs tabular-nums text-emerald-700">
                                    เลขอ้างอิง {paidResult.refNo}
                                </p>
                            ) : null}
                            <div className="mt-5 flex justify-center gap-2.5">
                                <button
                                    type="button"
                                    onClick={handleBackToSelect}
                                    className="inline-flex h-10 cursor-pointer items-center justify-center rounded-xl bg-brand-600 px-5 text-sm font-semibold text-white transition hover:bg-brand-700"
                                >
                                    เติมเงินอีกครั้ง
                                </button>
                                <button
                                    type="button"
                                    onClick={onClose}
                                    className="inline-flex h-10 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                                >
                                    ปิดหน้าต่าง
                                </button>
                            </div>
                        </div>
                    ) : null}

                    <div className="border-t border-slate-200 pt-5">
                        <div className="mb-3 flex items-center justify-between gap-2">
                            <div>
                                <h3 className="text-sm font-bold text-slate-900">
                                    รายการเติมเงินล่าสุด
                                </h3>
                                <p className="text-xs text-slate-500">
                                    แสดงหน้าละ {PAGE_SIZE} รายการ (ทั้งหมด {totalRecords} รายการ)
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => void loadRechargeList(pageIndex)}
                                disabled={listLoading}
                                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                <svg
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2"
                                    className={`size-3.5 ${listLoading ? 'animate-spin' : ''}`}
                                >
                                    <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99"
                                    />
                                </svg>
                                <span>รีเฟรช</span>
                            </button>
                        </div>

                        {listError ? (
                            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                                {listError}
                            </div>
                        ) : listLoading && records.length === 0 ? (
                            <div
                                role="status"
                                aria-label="กำลังโหลดรายการเติมเงิน"
                                className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200"
                            >
                                {[0, 1, 2, 3].map((row) => (
                                    <div key={row} aria-hidden="true" className="flex items-center justify-between gap-3 px-4 py-3">
                                        <div className="space-y-1.5">
                                            <span className="block h-4 w-24 rounded bg-slate-200 motion-safe:animate-pulse motion-reduce:animate-none" />
                                            <span className="block h-3 w-36 rounded bg-slate-100 motion-safe:animate-pulse motion-reduce:animate-none" />
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <span className="block h-5 w-16 rounded-full bg-slate-100 motion-safe:animate-pulse motion-reduce:animate-none" />
                                            <span className="block h-4 w-14 rounded bg-slate-200 motion-safe:animate-pulse motion-reduce:animate-none" />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : records.length === 0 ? (
                            <div className="rounded-xl border border-slate-200 bg-surface-app px-4 py-6 text-center text-xs text-slate-500">
                                ยังไม่มีประวัติการเติมเงิน
                            </div>
                        ) : (
                            <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200">
                                {records.map((record) => {
                                    const badge = getStatusBadge(record.payStatus)
                                    return (
                                        <div
                                            key={record.id}
                                            className="flex items-center justify-between gap-3 bg-white px-4 py-3 text-sm"
                                        >
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-2">
                                                    <span className="truncate font-semibold tabular-nums text-slate-900">
                                                        {record.refNo || record.billId}
                                                    </span>
                                                    <span
                                                        className={`inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${badge.className}`}
                                                    >
                                                        {badge.label}
                                                    </span>
                                                </div>
                                                <div className="mt-0.5 truncate text-xs tabular-nums text-slate-500">
                                                    {record.createTime}
                                                </div>
                                            </div>
                                            <div className="shrink-0 text-right font-bold tabular-nums text-slate-900">
                                                ฿{formatBalance(record.amount)}
                                            </div>
                                        </div>
                                    )
                                })}
                            </div>
                        )}

                        {totalPages > 1 ? (
                            <div className="mt-3 flex items-center justify-between text-xs text-slate-600">
                                <span>
                                    หน้า {pageIndex} / {totalPages}
                                </span>
                                <div className="flex gap-2">
                                    <button
                                        type="button"
                                        disabled={listLoading || pageIndex <= 1}
                                        onClick={() => void loadRechargeList(pageIndex - 1)}
                                        className="h-8 cursor-pointer rounded-lg border border-slate-200 bg-white px-3 font-semibold transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                        ก่อนหน้า
                                    </button>
                                    <button
                                        type="button"
                                        disabled={listLoading || pageIndex >= totalPages}
                                        onClick={() => void loadRechargeList(pageIndex + 1)}
                                        className="h-8 cursor-pointer rounded-lg border border-slate-200 bg-white px-3 font-semibold transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                        ถัดไป
                                    </button>
                                </div>
                            </div>
                        ) : null}
                    </div>
                </div>
            </div>
        </div>
    )
}
