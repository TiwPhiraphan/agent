import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
    type ClipboardEvent,
    type SubmitEvent,
} from 'react'
import session from '../../lib/session'
import { DatePicker } from '../components/DatePicker'
import QrScannerModal from '../components/QrScannerModal'
import type {
    DropOffOrder,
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
} from '../../worker/types/mysave/drop-off'

type DropOffTab = 'action' | 'confirm' | 'received' | 'courier'

type DropOffListState = {
    records: DropOffOrder[]
    total: number
    pages: number
    current: number
    size: number
}

type CourierFilters = {
    pno: string
    srcName: string
    dstName: string
    startDate: string
    endDate: string
    pageSize: number
}

const PAGE_SIZES = [10, 30, 50, 100]

const THAI_CHAR_REGEX = /[\u0E00-\u0E7F]/g

// แปลงคีย์บอร์ดภาษาไทย (Kedmanee) เป็นภาษาอังกฤษ (QWERTY) สำหรับเลขพัสดุ
const THAI_TO_EN_MAP: Record<string, string> = {
    'ๅ': '1',
    'ภ': '4',
    'ถ': '5',
    'ุ': '6',
    'ึ': '7',
    'ค': '8',
    'ต': '9',
    'จ': '0',
    'ข': '-',
    '๑': '2',
    '๒': '3',
    '๓': '4',
    '๔': '5',
    'ู': '6',
    '฿': '7',
    '๕': '8',
    '๖': '9',
    '๗': '0',
    'ๆ': 'q',
    'ไ': 'w',
    'ำ': 'e',
    'พ': 'r',
    'ะ': 't',
    'ั': 'y',
    'ี': 'u',
    'ร': 'i',
    'น': 'o',
    'ย': 'p',
    'ฟ': 'a',
    'ห': 's',
    'ก': 'd',
    'ด': 'f',
    'เ': 'g',
    '้': 'h',
    '่': 'j',
    'า': 'k',
    'ส': 'l',
    'ผ': 'z',
    'ป': 'x',
    'แ': 'c',
    'อ': 'v',
    'ิ': 'b',
    'ื': 'n',
    'ท': 'm',
    '๐': 'Q',
    '"': 'W',
    'ฎ': 'E',
    'ฑ': 'R',
    'ธ': 'T',
    'ํ': 'Y',
    '๊': 'U',
    'ณ': 'I',
    'ฯ': 'O',
    'ญ': 'P',
    'ฤ': 'A',
    'ฆ': 'S',
    'ฏ': 'D',
    'โ': 'F',
    'ฌ': 'G',
    '็': 'H',
    '๋': 'J',
    'ษ': 'K',
    'ศ': 'L',
    '(': 'Z',
    ')': 'X',
    'ฉ': 'C',
    'ฮ': 'V',
    'ฺ': 'B',
    '์': 'N',
    '?': 'M',
}

function normalizeTrackingInput(value: string): string {
    let out = ''
    for (const ch of value) {
        out += THAI_TO_EN_MAP[ch] ?? ch
    }
    return out.replace(THAI_CHAR_REGEX, '')
}

function parseTrackingTokens(raw: string): string[] {
    return normalizeTrackingInput(raw)
        .split(/[\s,;|\n\r]+/)
        .map((item) => item.trim().toUpperCase())
        .filter(Boolean)
}

function formatDateTime(value: string | null | undefined): string {
    if (!value || value.startsWith('1000-01-01')) return '—'
    const normalized = value.replace(' ', 'T')
    const date = new Date(
        /(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized)
            ? normalized
            : `${normalized}+07:00`,
    )
    if (Number.isNaN(date.getTime())) return value
    return new Intl.DateTimeFormat('th-TH', {
        timeZone: 'Asia/Bangkok',
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    }).format(date)
}

function formatDimension(order: DropOffOrder): string {
    const l = Number(order.length) || 0
    const w = Number(order.width) || 0
    const h = Number(order.height) || 0
    return `${l} × ${w} × ${h} ซม.`
}

function formatWeight(weight: string | number): string {
    const num = Number(weight)
    if (Number.isNaN(num)) return String(weight || '—')
    return `${num.toFixed(2)} กก.`
}

function getPlatformBadgeClass(platform: string): string {
    const p = platform.toUpperCase()
    if (p.includes('SHOPEE')) return 'border-orange-200 bg-orange-50 text-orange-700'
    if (p.includes('LAZADA')) return 'border-indigo-200 bg-indigo-50 text-indigo-700'
    if (p.includes('TIKTOK')) return 'border-slate-300 bg-slate-100 text-slate-800'
    return 'border-[#CBE3DF] bg-[#E5F3F0] text-[#126E65]'
}

function getCategoryLabel(order: DropOffOrder): { label: string; isCod: boolean } {
    const isCod = order.codEnabled === 1
    if (order.expressCategory === 2) {
        return { label: isCod ? 'COD / พัสดุทั่วไป' : 'พัสดุพิเศษ', isCod }
    }
    return { label: isCod ? 'COD / พัสดุทั่วไป' : 'พัสดุทั่วไป', isCod }
}

function toPickUpPayload(orders: DropOffOrder[], isPrePickUp: boolean): PickUpOrdersPayload {
    return orders.map((item) => ({
        id: item.id,
        weight: String(item.weight ?? '1.000'),
        width: String(item.width ?? '1.00'),
        length: String(item.length ?? '1.00'),
        height: String(item.height ?? '1.00'),
        photo: item.photo ?? '',
        isPrePickUp,
        pickUpWay: isPrePickUp ? 1 : 0,
    }))
}

export default function DropOffPage() {
    const inputRef = useRef<HTMLInputElement | null>(null)
    const [scanInput, setScanInput] = useState('')
    const [stagedPnos, setStagedPnos] = useState<string[]>([])
    const [scannerOpen, setScannerOpen] = useState(false)

    const [activeTab, setActiveTab] = useState<DropOffTab>('action')
    const [banner, setBanner] = useState<{
        type: 'success' | 'error' | 'warn'
        text: string
    } | null>(null)

    // Tab 1: พัสดุที่ต้องดำเนินการ
    const [actionOrders, setActionOrders] = useState<DropOffOrder[]>([])
    const [checkingUnpick, setCheckingUnpick] = useState(false)
    const [prePickingIds, setPrePickingIds] = useState<Set<string>>(new Set())

    // Tab 2: พัสดุที่รอยืนยัน
    const [confirmOrders, setConfirmOrders] = useState<DropOffOrder[]>([])
    const [loadingConfirm, setLoadingConfirm] = useState(false)
    const [confirmingIds, setConfirmingIds] = useState<Set<string>>(new Set())

    // Tab 3: พัสดุที่จุดบริการรับแล้ว (pkgStatus = 2)
    const [receivedList, setReceivedList] = useState<DropOffListState>({
        records: [],
        total: 0,
        pages: 1,
        current: 1,
        size: 10,
    })
    const [loadingReceived, setLoadingReceived] = useState(false)
    const [receivedPage, setReceivedPage] = useState(1)
    const [receivedPageSize, setReceivedPageSize] = useState(10)
    const [receivedSearch, setReceivedSearch] = useState('')
    const [selectedReceivedIds, setSelectedReceivedIds] = useState<string[]>([])
    const [printingIds, setPrintingIds] = useState<Set<string>>(new Set())
    const [batchPrinting, setBatchPrinting] = useState(false)

    // Tab 4: พัสดุที่คูเรียร์รับแล้ว (pkgStatus = 4)
    const [courierList, setCourierList] = useState<DropOffListState>({
        records: [],
        total: 0,
        pages: 1,
        current: 1,
        size: 10,
    })
    const [loadingCourier, setLoadingCourier] = useState(false)
    const [courierPage, setCourierPage] = useState(1)
    const [courierFilters, setCourierFilters] = useState<CourierFilters>({
        pno: '',
        srcName: '',
        dstName: '',
        startDate: '',
        endDate: '',
        pageSize: 10,
    })
    const [appliedCourierFilters, setAppliedCourierFilters] = useState<CourierFilters>({
        pno: '',
        srcName: '',
        dstName: '',
        startDate: '',
        endDate: '',
        pageSize: 10,
    })

    // Detail modal & copy feedback
    const [detailOrder, setDetailOrder] = useState<DropOffOrder | null>(null)
    const [copiedPno, setCopiedPno] = useState<string | null>(null)

    useEffect(() => {
        inputRef.current?.focus()
    }, [])

    const addPnosToStage = useCallback((tokens: string[]) => {
        if (tokens.length === 0) return
        setStagedPnos((prev) => {
            const existing = new Set(prev)
            const next = [...prev]
            for (const token of tokens) {
                if (!existing.has(token)) {
                    existing.add(token)
                    next.push(token)
                }
            }
            return next
        })
    }, [])

    const handleQrScan = useCallback((pno: string): 'added' | 'duplicate' => {
        let outcome: 'added' | 'duplicate' = 'duplicate'
        setStagedPnos((prev) => {
            if (prev.includes(pno)) {
                outcome = 'duplicate'
                return prev
            }
            outcome = 'added'
            return [...prev, pno]
        })
        return outcome
    }, [])

    const handleScanInputChange = (rawValue: string) => {
        setScanInput(normalizeTrackingInput(rawValue))
    }

    const handleInputFormSubmit = (event: SubmitEvent) => {
        event.preventDefault()
        const tokens = parseTrackingTokens(scanInput)
        if (tokens.length === 0) return
        addPnosToStage(tokens)
        setScanInput('')
        inputRef.current?.focus()
    }

    const handleInputPaste = (event: ClipboardEvent<HTMLInputElement>) => {
        const text = event.clipboardData.getData('text')
        const tokens = parseTrackingTokens(text)
        if (tokens.length > 0) {
            event.preventDefault()
            addPnosToStage(tokens)
            setScanInput('')
            inputRef.current?.focus()
        } else if (normalizeTrackingInput(text) !== text) {
            event.preventDefault()
        }
    }

    const removeStagedPno = (pno: string) => {
        setStagedPnos((prev) => prev.filter((item) => item !== pno))
    }

    const fetchPrePickList = useCallback(async () => {
        setLoadingConfirm(true)
        try {
            const client = new session.init()
            const res = await client.fetch<
                Partial<QueryPrePickPkgListPayload>,
                QueryPrePickPkgListResult
            >('POST', '/api/mysave/drop-off/pre-pick-list', {
                pno: '',
                pageIndex: 1,
                pageSize: 500,
            })
            if (res.code === 200 && Array.isArray(res.data)) {
                setConfirmOrders(res.data)
            } else {
                setBanner({
                    type: 'error',
                    text: res.msg || 'ไม่สามารถโหลดรายการพัสดุที่รอยืนยันได้',
                })
            }
        } finally {
            setLoadingConfirm(false)
        }
    }, [])

    const fetchReceivedList = useCallback(
        async (page = receivedPage, pageSize = receivedPageSize, search = receivedSearch) => {
            setLoadingReceived(true)
            try {
                const client = new session.init()
                const pnos = parseTrackingTokens(search)
                const res = await client.fetch<
                    Omit<QueryDropOffListPayload, 'agentId'>,
                    QueryDropOffListResult
                >('POST', '/api/mysave/drop-off/list', {
                    dropOffPlatform: 'FLASH',
                    expressCode: '',
                    pkgStatus: 2,
                    pnos,
                    pageIndex: page,
                    pageSize,
                    srcName: '',
                    dstName: '',
                    startTime: '',
                    endTime: '',
                })
                if (res.code === 200 && res.data) {
                    setReceivedList({
                        records: res.data.records ?? [],
                        total: res.data.total ?? 0,
                        pages: Math.max(1, res.data.pages ?? 1),
                        current: res.data.current ?? page,
                        size: res.data.size ?? pageSize,
                    })
                    setSelectedReceivedIds([])
                } else {
                    setBanner({
                        type: 'error',
                        text: res.msg || 'ไม่สามารถโหลดรายการพัสดุที่จุดบริการรับแล้วได้',
                    })
                }
            } finally {
                setLoadingReceived(false)
            }
        },
        [receivedPage, receivedPageSize, receivedSearch],
    )

    const fetchCourierList = useCallback(
        async (page = courierPage, filters = appliedCourierFilters) => {
            setLoadingCourier(true)
            try {
                const client = new session.init()
                const res = await client.fetch<
                    Omit<QueryDropOffListPayload, 'agentId'>,
                    QueryDropOffListResult
                >('POST', '/api/mysave/drop-off/list', {
                    dropOffPlatform: 'FLASH',
                    expressCode: '',
                    pkgStatus: 4,
                    pnos: parseTrackingTokens(filters.pno),
                    pageIndex: page,
                    pageSize: filters.pageSize,
                    srcName: filters.srcName.trim(),
                    dstName: filters.dstName.trim(),
                    startTime: filters.startDate ? `${filters.startDate} 00:00:00` : '',
                    endTime: filters.endDate ? `${filters.endDate} 23:59:59` : '',
                })
                if (res.code === 200 && res.data) {
                    setCourierList({
                        records: res.data.records ?? [],
                        total: res.data.total ?? 0,
                        pages: Math.max(1, res.data.pages ?? 1),
                        current: res.data.current ?? page,
                        size: res.data.size ?? filters.pageSize,
                    })
                } else {
                    setBanner({
                        type: 'error',
                        text: res.msg || 'ไม่สามารถโหลดรายการพัสดุที่คูเรียร์รับแล้วได้',
                    })
                }
            } finally {
                setLoadingCourier(false)
            }
        },
        [courierPage, appliedCourierFilters],
    )

    useEffect(() => {
        void fetchPrePickList()
    }, [fetchPrePickList])

    useEffect(() => {
        if (activeTab === 'confirm') {
            void fetchPrePickList()
        } else if (activeTab === 'received') {
            void fetchReceivedList(receivedPage, receivedPageSize, receivedSearch)
        } else if (activeTab === 'courier') {
            void fetchCourierList(courierPage, appliedCourierFilters)
        }
    }, [
        activeTab,
        receivedPage,
        receivedPageSize,
        courierPage,
        appliedCourierFilters,
        fetchPrePickList,
        fetchReceivedList,
        fetchCourierList,
        receivedSearch,
    ])

    const handleCheckAllStaged = async () => {
        if (stagedPnos.length === 0 || checkingUnpick) return
        setCheckingUnpick(true)
        setBanner(null)
        try {
            const client = new session.init()
            const res = await client.fetch<QueryUnPickPkgListPayload, QueryUnPickPkgListResult>(
                'POST',
                '/api/mysave/drop-off/unpick-list',
                {
                    pnos: stagedPnos,
                    isPrint: false,
                    dropOffPlatform: 'FLASH',
                    rebateMobile: '',
                    pageIndex: 1,
                    pageSize: 500,
                },
            )
            if (res.code !== 200 || !res.data) {
                setBanner({
                    type: 'error',
                    text: res.msg || 'ตรวจสอบเลขพัสดุไม่สำเร็จ',
                })
                return
            }

            const orders = res.data.orders ?? []
            const notExist = res.data.notExistPnos ?? []

            if (orders.length > 0) {
                setActionOrders((prev) => {
                    const map = new Map(prev.map((item) => [item.id, item]))
                    for (const order of orders) {
                        map.set(order.id, order)
                    }
                    return Array.from(map.values())
                })
                setActiveTab('action')
            }

            setStagedPnos([])

            if (notExist.length > 0 && orders.length > 0) {
                setBanner({
                    type: 'warn',
                    text: `พบพัสดุ ${orders.length} รายการ และไม่พบในระบบ ${notExist.length} รายการ: ${notExist.join(', ')}`,
                })
            } else if (notExist.length > 0) {
                setBanner({
                    type: 'warn',
                    text: `ไม่พบเลขพัสดุในระบบ Drop-Off: ${notExist.join(', ')}`,
                })
            } else if (orders.length === 0) {
                setBanner({
                    type: 'warn',
                    text: 'ไม่พบรายการพัสดุที่รอรับเข้าระบบ',
                })
            } else {
                setBanner({
                    type: 'success',
                    text: `ดึงข้อมูลพัสดุสำเร็จ ${orders.length} รายการ`,
                })
            }
        } finally {
            setCheckingUnpick(false)
        }
    }

    const handlePrePickUp = async (targets: DropOffOrder[]) => {
        if (targets.length === 0) return
        const targetIds = targets.map((t) => t.id)
        setPrePickingIds((prev) => {
            const next = new Set(prev)
            targetIds.forEach((id) => next.add(id))
            return next
        })
        setBanner(null)
        try {
            const client = new session.init()
            const res = await client.fetch<PickUpOrdersPayload, PickUpOrdersResult>(
                'POST',
                '/api/mysave/drop-off/pickup',
                toPickUpPayload(targets, true),
            )
            if (res.code !== 200) {
                setBanner({
                    type: 'error',
                    text: res.msg || 'Pre Pickup พัสดุไม่สำเร็จ',
                })
                return
            }
            const idSet = new Set(targetIds)
            setActionOrders((prev) => prev.filter((item) => !idSet.has(item.id)))
            setBanner({
                type: 'success',
                text: `Pre Pickup สำเร็จ ${targets.length} รายการ ส่งต่อไปยัง "พัสดุที่รอยืนยัน" แล้ว`,
            })
            await fetchPrePickList()
        } finally {
            setPrePickingIds((prev) => {
                const next = new Set(prev)
                targetIds.forEach((id) => next.delete(id))
                return next
            })
        }
    }

    const handleConfirmPickUp = async (targets: DropOffOrder[]) => {
        if (targets.length === 0) return
        const targetIds = targets.map((t) => t.id)
        setConfirmingIds((prev) => {
            const next = new Set(prev)
            targetIds.forEach((id) => next.add(id))
            return next
        })
        setBanner(null)
        try {
            const client = new session.init()
            const res = await client.fetch<PickUpOrdersPayload, PickUpOrdersResult>(
                'POST',
                '/api/mysave/drop-off/pickup',
                toPickUpPayload(targets, false),
            )
            if (res.code !== 200) {
                setBanner({
                    type: 'error',
                    text: res.msg || 'ยืนยันรับพัสดุไม่สำเร็จ',
                })
                return
            }
            const idSet = new Set(targetIds)
            setConfirmOrders((prev) => prev.filter((item) => !idSet.has(item.id)))
            setBanner({
                type: 'success',
                text: `ยืนยันรับพัสดุสำเร็จ ${targets.length} รายการ ส่งต่อไปยัง "พัสดุที่จุดบริการรับแล้ว"`,
            })
            void fetchPrePickList()
            if (activeTab === 'received') {
                void fetchReceivedList(1, receivedPageSize, receivedSearch)
            }
        } finally {
            setConfirmingIds((prev) => {
                const next = new Set(prev)
                targetIds.forEach((id) => next.delete(id))
                return next
            })
        }
    }

    const handlePrintOrders = async (pkgIds: string[], isBatch = false) => {
        if (pkgIds.length === 0) return
        if (isBatch) {
            setBatchPrinting(true)
        } else {
            setPrintingIds((prev) => {
                const next = new Set(prev)
                pkgIds.forEach((id) => next.add(id))
                return next
            })
        }
        setBanner(null)
        try {
            const client = new session.init()
            const res = await client.fetch<PrintDropOffOrderPayload, PrintDropOffOrderResult>(
                'POST',
                '/api/mysave/drop-off/print',
                { pkgIds },
            )
            if (res.code === 200 && res.data) {
                window.open(res.data, '_blank', 'noopener,noreferrer')
                void fetchReceivedList(receivedPage, receivedPageSize, receivedSearch)
            } else {
                setBanner({
                    type: 'error',
                    text: res.msg || 'ไม่สามารถสร้างไฟล์ใบปะหน้าได้',
                })
            }
        } finally {
            if (isBatch) {
                setBatchPrinting(false)
            } else {
                setPrintingIds((prev) => {
                    const next = new Set(prev)
                    pkgIds.forEach((id) => next.delete(id))
                    return next
                })
            }
        }
    }

    const handleCopyPno = async (pno: string) => {
        try {
            await navigator.clipboard.writeText(pno)
            setCopiedPno(pno)
            setTimeout(() => {
                setCopiedPno((current) => (current === pno ? null : current))
            }, 1500)
        } catch {
            // Ignore clipboard errors
        }
    }

    const allReceivedSelected = useMemo(() => {
        if (receivedList.records.length === 0) return false
        return receivedList.records.every((r) => selectedReceivedIds.includes(r.id))
    }, [receivedList.records, selectedReceivedIds])

    const toggleSelectAllReceived = () => {
        if (allReceivedSelected) {
            setSelectedReceivedIds([])
        } else {
            setSelectedReceivedIds(receivedList.records.map((r) => r.id))
        }
    }

    const toggleSelectReceived = (id: string) => {
        setSelectedReceivedIds((prev) =>
            prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
        )
    }

    const tabs: Array<{ id: DropOffTab; label: string; count?: number }> = [
        { id: 'action', label: 'พัสดุที่ต้องดำเนินการ', count: actionOrders.length },
        { id: 'confirm', label: 'พัสดุที่รอยืนยัน', count: confirmOrders.length },
        { id: 'received', label: 'พัสดุที่จุดบริการรับแล้ว', count: receivedList.total || undefined },
        { id: 'courier', label: 'พัสดุที่คูเรียร์รับแล้ว' },
    ]

    return (
        <div className="mx-auto max-w-7xl space-y-5">
            {/* Scanner & Staging Card */}
            <section className="rounded-2xl border border-[#DCE9E7] bg-white p-4 shadow-xs sm:p-6">
                <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <h2 className="text-lg font-bold text-[#183C43]">รับพัสดุ Drop-Off</h2>
                        <p className="text-xs text-slate-500">
                            สแกนหรือกรอกเลขพัสดุ (กด Enter หรือวางข้อความเพื่อเพิ่มเข้าโซนพักทันที)
                        </p>
                    </div>
                    <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-[#CBE3DF] bg-[#E5F3F0] px-3 py-1 text-xs font-semibold text-[#126E65]">
                        แพลตฟอร์ม: FLASH Drop-Off
                    </span>
                </div>

                <form onSubmit={handleInputFormSubmit} className="mt-4">
                    <div className="flex items-stretch overflow-hidden rounded-xl border border-[#CBE3DF] bg-[#F4F8F7] transition focus-within:border-[#168579] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#168579]/15">
                        <div className="flex items-center pl-3.5 text-[#168579]" aria-hidden="true">
                            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 4.5h3v3h-3v-3zm13.5 0h3v3h-3v-3zm-13.5 12h3v3h-3v-3zm6-12h4.5m-4.5 3h4.5m-10.5 4.5h16.5m-12 4.5h4.5m-4.5 3h4.5m4.5-3h3v3h-3v-3z" />
                            </svg>
                        </div>
                        <input
                            ref={inputRef}
                            type="text"
                            autoFocus
                            autoCapitalize="characters"
                            autoCorrect="off"
                            spellCheck={false}
                            value={scanInput}
                            onChange={(e) => handleScanInputChange(e.target.value)}
                            onPaste={handleInputPaste}
                            placeholder="สแกน หรือกรอกเลขพัสดุ เช่น TH35029GUKYP3D แล้วกด Enter"
                            className="w-full min-w-0 flex-1 bg-transparent px-3 py-3 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
                        />
                        {scanInput.trim() && (
                            <button
                                type="submit"
                                className="border-l cursor-pointer border-[#CBE3DF] bg-[#E5F3F0] px-3.5 text-xs font-semibold text-[#126E65] transition hover:bg-[#d5ece7]"
                            >
                                เพิ่ม
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => setScannerOpen(true)}
                            title="เปิดกล้องสแกน QR Code"
                            className="flex items-center cursor-pointer gap-1.5 border-l border-[#CBE3DF] bg-[#168579] px-4 text-sm font-semibold text-white transition hover:bg-[#126E65]"
                        >
                            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z" />
                                <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0zM18.75 10.5h.008v.008h-.008V10.5z" />
                            </svg>
                            <span className="hidden sm:inline">สแกน QR</span>
                        </button>
                    </div>
                </form>

                {/* โซนพักเลขพัสดุ */}
                <div className="mt-4 rounded-xl border border-dashed border-[#CBE3DF] bg-[#F4F8F7]/65 p-3.5 sm:p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-[#183C43]">
                                โซนพักเลขพัสดุ
                            </span>
                            <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-[#168579] ring-1 ring-[#CBE3DF] tabular-nums">
                                {stagedPnos.length} รายการ
                            </span>
                        </div>
                        <div className="flex items-center gap-2">
                            {stagedPnos.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setStagedPnos([])}
                                    className="rounded-lg cursor-pointer px-2.5 py-1.5 text-xs font-medium text-slate-500 transition hover:bg-white hover:text-rose-600"
                                >
                                    ล้างทั้งหมด
                                </button>
                            )}
                            <button
                                type="button"
                                disabled={stagedPnos.length === 0 || checkingUnpick}
                                onClick={() => void handleCheckAllStaged()}
                                className="inline-flex items-center cursor-pointer gap-1.5 rounded-xl bg-[#168579] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#126E65] disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
                            >
                                {checkingUnpick ? 'กำลังตรวจสอบ...' : `ตรวจสอบทั้งหมด (${stagedPnos.length})`}
                            </button>
                        </div>
                    </div>

                    {stagedPnos.length === 0 ? (
                        <p className="mt-3 text-center text-xs text-slate-400">
                            ยังไม่มีเลขพัสดุในโซนพัก — สแกน QR หรือพิมพ์/วางเลขพัสดุเพื่อเริ่มต้น
                        </p>
                    ) : (
                        <div className="mt-3 flex flex-wrap gap-2">
                            {stagedPnos.map((pno) => (
                                <span
                                    key={pno}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBE3DF] bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 shadow-2xs tabular-nums"
                                >
                                    {pno}
                                    <button
                                        type="button"
                                        onClick={() => removeStagedPno(pno)}
                                        className="rounded-full cursor-pointer p-0.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                                        aria-label={`ลบ ${pno}`}
                                    >
                                        <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2}>
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                                        </svg>
                                    </button>
                                </span>
                            ))}
                        </div>
                    )}
                </div>
            </section>

            {/* Status Banner */}
            {banner && (
                <div
                    className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${banner.type === 'success'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        : banner.type === 'warn'
                            ? 'border-amber-200 bg-amber-50 text-amber-900'
                            : 'border-rose-200 bg-rose-50 text-rose-900'
                        }`}
                >
                    <span>{banner.text}</span>
                    <button
                        type="button"
                        onClick={() => setBanner(null)}
                        className="shrink-0 cursor-pointer rounded-md p-1 opacity-70 hover:opacity-100"
                        aria-label="ปิดการแจ้งเตือน"
                    >
                        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>
            )}

            {/* 4 Sub-tabs Navigation */}
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                {tabs.map((tab) => {
                    const active = activeTab === tab.id
                    return (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => setActiveTab(tab.id)}
                            className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition sm:text-sm ${active
                                ? 'border-[#168579] bg-[#168579] text-white shadow-xs'
                                : 'border-[#DCE9E7] bg-white text-slate-700 hover:border-[#CBE3DF] hover:bg-[#F4F8F7]'
                                }`}
                        >
                            <span>{tab.label}</span>
                            {typeof tab.count === 'number' && (
                                <span
                                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${active
                                        ? 'bg-white/20 text-white'
                                        : 'bg-[#E5F3F0] text-[#126E65]'
                                        }`}
                                >
                                    {tab.count}
                                </span>
                            )}
                        </button>
                    )
                })}
            </div>

            {/* Tab 1: พัสดุที่ต้องดำเนินการ */}
            {activeTab === 'action' && (
                <section className="rounded-2xl border border-[#DCE9E7] bg-white p-4 shadow-xs sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                        <div>
                            <h3 className="text-base font-bold text-[#183C43]">
                                พัสดุที่ต้องดำเนินการ
                            </h3>
                            <p className="text-xs text-slate-500">
                                ตรวจสอบข้อมูลผู้ส่ง แพลตฟอร์ม น้ำหนัก และขนาด ก่อนกด Pre Pickup
                            </p>
                        </div>
                        <button
                            type="button"
                            disabled={actionOrders.length === 0 || prePickingIds.size > 0}
                            onClick={() => void handlePrePickUp(actionOrders)}
                            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#168579] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#126E65] disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
                        >
                            {prePickingIds.size > 0
                                ? 'กำลัง Pre Pickup...'
                                : `Pre Pickup หลายรายการ (${actionOrders.length})`}
                        </button>
                    </div>

                    {actionOrders.length === 0 ? (
                        <div className="py-12 text-center text-sm text-slate-400">
                            ยังไม่มีพัสดุที่ต้องดำเนินการ — กรุณาเพิ่มเลขพัสดุในโซนพักแล้วกด "ตรวจสอบทั้งหมด"
                        </div>
                    ) : (
                        <div className="mt-4 space-y-3">
                            {actionOrders.map((order) => {
                                const busy = prePickingIds.has(order.id)
                                return (
                                    <div
                                        key={order.id}
                                        className="flex flex-col gap-3 rounded-xl border border-[#DCE9E7] bg-[#F4F8F7]/50 p-4 sm:flex-row sm:items-center sm:justify-between"
                                    >
                                        <div className="min-w-0 flex-1 space-y-1.5">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="text-sm font-bold text-slate-900 tabular-nums">
                                                    {order.pno}
                                                </span>
                                                <span
                                                    className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${getPlatformBadgeClass(
                                                        order.clientName || order.dropOffPlatform,
                                                    )}`}
                                                >
                                                    {order.clientName || order.dropOffPlatform}
                                                </span>
                                                {order.outTradeNo && (
                                                    <span className="text-xs text-slate-400 tabular-nums">
                                                        Ref: {order.outTradeNo}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600">
                                                <span>
                                                    ผู้ส่ง: <strong className="text-slate-800">{order.srcName || '—'}</strong>
                                                </span>
                                                <span className="tabular-nums">
                                                    เบอร์โทรผู้ส่ง: <strong className="text-slate-800">{order.srcPhone || '—'}</strong>
                                                </span>
                                                <span className="tabular-nums">
                                                    น้ำหนัก: <strong className="text-slate-800">{formatWeight(order.weight)}</strong>
                                                </span>
                                                <span className="tabular-nums">
                                                    ขนาด: <strong className="text-slate-800">{formatDimension(order)}</strong>
                                                </span>
                                            </div>
                                        </div>

                                        <div className="flex shrink-0 items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={() => setDetailOrder(order)}
                                                className="rounded-lg cursor-pointer border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
                                            >
                                                รายละเอียด
                                            </button>
                                            <button
                                                type="button"
                                                disabled={busy}
                                                onClick={() => void handlePrePickUp([order])}
                                                className="rounded-lg cursor-pointer bg-[#168579] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#126E65] disabled:opacity-50"
                                            >
                                                {busy ? 'กำลังส่ง...' : 'Pre Pickup'}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setActionOrders((prev) =>
                                                        prev.filter((item) => item.id !== order.id),
                                                    )
                                                }
                                                className="rounded-lg cursor-pointer p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                                                title="นำออกจากรายการ"
                                                aria-label={`นำ ${order.pno} ออก`}
                                            >
                                                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                                                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                                                </svg>
                                            </button>
                                        </div>
                                    </div>
                                )
                            })}
                        </div>
                    )}
                </section>
            )}

            {/* Tab 2: พัสดุที่รอยืนยัน */}
            {activeTab === 'confirm' && (
                <section className="rounded-2xl border border-[#DCE9E7] bg-white p-4 shadow-xs sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                        <div>
                            <h3 className="text-base font-bold text-[#183C43]">
                                พัสดุที่รอยืนยัน
                            </h3>
                            <p className="text-xs text-slate-500">
                                รายการที่ทำ Pre Pickup แล้ว กดยืนยันเพื่อรับเข้าจุดบริการ
                            </p>
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                disabled={loadingConfirm}
                                onClick={() => void fetchPrePickList()}
                                className="rounded-xl cursor-pointer border border-[#DCE9E7] bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-[#F4F8F7] disabled:opacity-50"
                            >
                                {loadingConfirm ? 'กำลังโหลด...' : 'รีเฟรช'}
                            </button>
                            <button
                                type="button"
                                disabled={confirmOrders.length === 0 || confirmingIds.size > 0}
                                onClick={() => void handleConfirmPickUp(confirmOrders)}
                                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#168579] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#126E65] disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
                            >
                                {confirmingIds.size > 0
                                    ? 'กำลังยืนยัน...'
                                    : `ยืนยันพัสดุทั้งหมด (${confirmOrders.length})`}
                            </button>
                        </div>
                    </div>

                    {loadingConfirm && confirmOrders.length === 0 ? (
                        <div className="py-12 text-center text-sm text-slate-400">
                            กำลังโหลดรายการพัสดุที่รอยืนยัน...
                        </div>
                    ) : confirmOrders.length === 0 ? (
                        <div className="py-12 text-center text-sm text-slate-400">
                            ไม่มีพัสดุที่รอยืนยัน
                        </div>
                    ) : (
                        <div className="mt-4 space-y-3">
                            {confirmOrders.map((order) => {
                                const busy = confirmingIds.has(order.id)
                                return (
                                    <div
                                        key={order.id}
                                        className="flex flex-col gap-3 rounded-xl border border-[#DCE9E7] bg-[#F4F8F7]/50 p-4 sm:flex-row sm:items-center sm:justify-between"
                                    >
                                        <div className="min-w-0 flex-1 space-y-1.5">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="text-sm font-bold text-slate-900 tabular-nums">
                                                    {order.pno}
                                                </span>
                                                <span
                                                    className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${getPlatformBadgeClass(
                                                        order.clientName || order.dropOffPlatform,
                                                    )}`}
                                                >
                                                    {order.clientName || order.dropOffPlatform}
                                                </span>
                                                <span className="text-xs text-slate-400 tabular-nums">
                                                    {formatDateTime(order.pickUpDate || order.updateTime)}
                                                </span>
                                            </div>
                                            <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600">
                                                <span>
                                                    ผู้ส่ง: <strong className="text-slate-800">{order.srcName || '—'}</strong> ({order.srcPhone || '—'})
                                                </span>
                                                <span>
                                                    ผู้รับ: <strong className="text-slate-800">{order.dstName || '—'}</strong>
                                                </span>
                                                <span className="tabular-nums">
                                                    น้ำหนัก: <strong className="text-slate-800">{formatWeight(order.weight)}</strong>
                                                </span>
                                                <span className="tabular-nums">
                                                    ขนาด: <strong className="text-slate-800">{formatDimension(order)}</strong>
                                                </span>
                                            </div>
                                        </div>

                                        <div className="flex shrink-0 items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={() => setDetailOrder(order)}
                                                className="rounded-lg cursor-pointer border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
                                            >
                                                รายละเอียด
                                            </button>
                                            <button
                                                type="button"
                                                disabled={busy}
                                                onClick={() => void handleConfirmPickUp([order])}
                                                className="rounded-lg cursor-pointer bg-[#168579] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#126E65] disabled:opacity-50"
                                            >
                                                {busy ? 'กำลังยืนยัน...' : 'ยืนยันพัสดุ'}
                                            </button>
                                        </div>
                                    </div>
                                )
                            })}
                        </div>
                    )}
                </section>
            )}

            {/* Tab 3: พัสดุที่จุดบริการรับแล้ว */}
            {activeTab === 'received' && (
                <section className="rounded-2xl border border-[#DCE9E7] bg-white p-4 shadow-xs sm:p-6">
                    <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            <h3 className="text-base font-bold text-[#183C43]">
                                พัสดุที่จุดบริการรับแล้ว
                            </h3>
                            <p className="text-xs text-slate-500 tabular-nums">
                                ทั้งหมด {receivedList.total.toLocaleString('th-TH')} รายการ
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <form
                                onSubmit={(e) => {
                                    e.preventDefault()
                                    setReceivedPage(1)
                                    void fetchReceivedList(1, receivedPageSize, receivedSearch)
                                }}
                                className="flex items-center gap-1.5"
                            >
                                <input
                                    type="text"
                                    value={receivedSearch}
                                    onChange={(e) =>
                                        setReceivedSearch(normalizeTrackingInput(e.target.value))
                                    }
                                    placeholder="ค้นหาเลขพัสดุ..."
                                    className="w-40 rounded-xl border border-[#DCE9E7] bg-[#F4F8F7] px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#168579] focus:bg-white focus:outline-none sm:w-48"
                                />
                                <button
                                    type="submit"
                                    className="rounded-xl cursor-pointer border border-[#DCE9E7] bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-[#F4F8F7]"
                                >
                                    ค้นหา
                                </button>
                            </form>

                            <div className="relative">
                                <select
                                    value={receivedPageSize}
                                    onChange={(e) => {
                                        setReceivedPageSize(Number(e.target.value))
                                        setReceivedPage(1)
                                    }}
                                    className="cursor-pointer appearance-none rounded-xl border border-[#DCE9E7] bg-white py-2 pr-8 pl-3 text-xs font-medium text-slate-700 focus:border-[#168579] focus:outline-none"
                                    aria-label="จำนวนรายการต่อหน้า"
                                >
                                    {PAGE_SIZES.map((size) => (
                                        <option key={size} value={size}>
                                            {size} / หน้า
                                        </option>
                                    ))}
                                </select>
                                <span
                                    className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-2.5 text-slate-400"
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
                            </div>

                            <button
                                type="button"
                                disabled={selectedReceivedIds.length === 0 || batchPrinting}
                                onClick={() => void handlePrintOrders(selectedReceivedIds, true)}
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#168579] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#126E65] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M6.72 13.829c-.24.03-.48.062-.72.096m.72-.096a42.415 42.415 0 0110.56 0m-10.56 0L6.34 18m10.94-4.171c.24.03.48.062.72.096m-.72-.096L17.66 18m0 0l.229 2.523a1.125 1.125 0 01-1.12 1.227H7.231c-.662 0-1.18-.568-1.12-1.227L6.34 18m11.318 0h1.091A2.25 2.25 0 0021 15.75V9.456c0-1.081-.768-2.015-1.837-2.175a48.055 48.055 0 00-1.913-.247M6.34 18H5.25A2.25 2.25 0 013 15.75V9.456c0-1.081.768-2.015 1.837-2.175a48.041 48.041 0 011.913-.247m10.5 0a48.536 48.536 0 00-10.5 0m10.5 0V3.375c0-.621-.504-1.125-1.125-1.125h-8.25c-.621 0-1.125.504-1.125 1.125v3.659M18 10.5h.008v.008H18V10.5zm-3 0h.008v.008H15V10.5z" />
                                </svg>
                                {batchPrinting
                                    ? 'กำลังสร้าง PDF...'
                                    : `พิมพ์ใบปะหน้าเป็นชุด (${selectedReceivedIds.length})`}
                            </button>
                        </div>
                    </div>

                    {loadingReceived && receivedList.records.length === 0 ? (
                        <div className="py-12 text-center text-sm text-slate-400">
                            กำลังโหลดรายการพัสดุ...
                        </div>
                    ) : receivedList.records.length === 0 ? (
                        <div className="py-12 text-center text-sm text-slate-400">
                            ไม่พบรายการพัสดุที่จุดบริการรับแล้ว
                        </div>
                    ) : (
                        <>
                            {/* Desktop Table */}
                            <div className="mt-4 hidden overflow-x-auto md:block">
                                <table className="w-full min-w-205 border-collapse text-left text-xs">
                                    <thead>
                                        <tr className="border-b border-[#DCE9E7] bg-[#F4F8F7] text-[11px] font-bold text-[#183C43]">
                                            <th className="w-10 px-3 py-3 text-center">
                                                <input
                                                    type="checkbox"
                                                    checked={allReceivedSelected}
                                                    onChange={toggleSelectAllReceived}
                                                    className="h-4 w-4 rounded border-slate-300 text-[#168579] focus:ring-[#168579]"
                                                    aria-label="เลือกทั้งหมด"
                                                />
                                            </th>
                                            <th className="px-3 py-3">เลขพัสดุ</th>
                                            <th className="px-3 py-3">วันที่</th>
                                            <th className="px-3 py-3">แพลตฟอร์ม</th>
                                            <th className="px-3 py-3">เบอร์ผู้ส่ง</th>
                                            <th className="px-3 py-3">ผู้ส่ง</th>
                                            <th className="px-3 py-3">ผู้รับ</th>
                                            <th className="px-3 py-3 text-right">ดำเนินการ</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {receivedList.records.map((record) => {
                                            const checked = selectedReceivedIds.includes(record.id)
                                            const printing = printingIds.has(record.id)
                                            return (
                                                <tr
                                                    key={record.id}
                                                    className={`transition hover:bg-[#F4F8F7]/60 ${checked ? 'bg-[#E5F3F0]/40' : ''
                                                        }`}
                                                >
                                                    <td className="px-3 py-3 text-center">
                                                        <input
                                                            type="checkbox"
                                                            checked={checked}
                                                            onChange={() => toggleSelectReceived(record.id)}
                                                            className="h-4 w-4 rounded border-slate-300 text-[#168579] focus:ring-[#168579]"
                                                            aria-label={`เลือก ${record.pno}`}
                                                        />
                                                    </td>
                                                    <td className="px-3 py-3 font-semibold text-slate-900 tabular-nums">
                                                        <div className="flex items-center gap-1.5">
                                                            <span>{record.pno}</span>
                                                            <button
                                                                type="button"
                                                                onClick={() => void handleCopyPno(record.pno)}
                                                                className="rounded p-1 cursor-pointer text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                                                title="คัดลอกเลขพัสดุ"
                                                            >
                                                                {copiedPno === record.pno ? (
                                                                    <span className="text-[10px] font-semibold text-emerald-600">✓</span>
                                                                ) : (
                                                                    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                                                                        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 17.25v3.375c0 .621-.504 1.125-1.125 1.125h-9.75a1.125 1.125 0 01-1.125-1.125V7.875c0-.621.504-1.125 1.125-1.125H6.75a9.06 9.06 0 011.5.124m7.5 10.376h3.375c.621 0 1.125-.504 1.125-1.125V11.25c0-4.46-3.243-8.161-7.5-8.876a9.06 9.06 0 00-1.5-.124H9.375c-.621 0-1.125.504-1.125 1.125v3.5m7.5 10.375H9.375a1.125 1.125 0 01-1.125-1.125v-9.25m12 6.625v-1.875a3.375 3.375 0 00-3.375-3.375h-1.5a1.125 1.125 0 01-1.125-1.125v-1.5a3.375 3.375 0 00-3.375-3.375H9.75" />
                                                                    </svg>
                                                                )}
                                                            </button>
                                                        </div>
                                                    </td>
                                                    <td className="px-3 py-3 text-slate-600 tabular-nums">
                                                        {formatDateTime(record.pickUpDate || record.createTime)}
                                                    </td>
                                                    <td className="px-3 py-3">
                                                        <span
                                                            className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-semibold ${getPlatformBadgeClass(
                                                                record.clientName || record.dropOffPlatform,
                                                            )}`}
                                                        >
                                                            {record.clientName || record.dropOffPlatform}
                                                        </span>
                                                    </td>
                                                    <td className="px-3 py-3 text-slate-600 tabular-nums">
                                                        {record.srcPhone || '—'}
                                                    </td>
                                                    <td className="max-w-40 truncate px-3 py-3 text-slate-800">
                                                        {record.srcName || '—'}
                                                    </td>
                                                    <td className="max-w-40 truncate px-3 py-3 text-slate-800">
                                                        {record.dstName || '—'}
                                                    </td>
                                                    <td className="px-3 py-3 text-right">
                                                        <div className="inline-flex items-center gap-1.5">
                                                            <button
                                                                type="button"
                                                                disabled={printing}
                                                                onClick={() => void handlePrintOrders([record.id])}
                                                                className="rounded-lg cursor-pointer bg-[#E5F3F0] px-2.5 py-1.5 text-xs font-semibold text-[#126E65] transition hover:bg-[#d5ece7] disabled:opacity-50"
                                                            >
                                                                {printing ? 'กำลังพิมพ์...' : 'พิมพ์ใบปะหน้า'}
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => setDetailOrder(record)}
                                                                className="rounded-lg cursor-pointer border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
                                                            >
                                                                ดูรายละเอียด
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            )
                                        })}
                                    </tbody>
                                </table>
                            </div>

                            {/* Mobile Cards */}
                            <div className="mt-4 space-y-3 md:hidden">
                                {receivedList.records.map((record) => {
                                    const checked = selectedReceivedIds.includes(record.id)
                                    const printing = printingIds.has(record.id)
                                    return (
                                        <div
                                            key={record.id}
                                            className={`rounded-xl border p-3.5 ${checked
                                                ? 'border-[#168579] bg-[#E5F3F0]/35'
                                                : 'border-[#DCE9E7] bg-white'
                                                }`}
                                        >
                                            <div className="flex items-start justify-between gap-2">
                                                <label className="flex items-center gap-2.5">
                                                    <input
                                                        type="checkbox"
                                                        checked={checked}
                                                        onChange={() => toggleSelectReceived(record.id)}
                                                        className="h-4 w-4 rounded border-slate-300 text-[#168579]"
                                                    />
                                                    <span className="text-sm font-bold text-slate-900 tabular-nums">
                                                        {record.pno}
                                                    </span>
                                                </label>
                                                <span
                                                    className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${getPlatformBadgeClass(
                                                        record.clientName || record.dropOffPlatform,
                                                    )}`}
                                                >
                                                    {record.clientName || record.dropOffPlatform}
                                                </span>
                                            </div>
                                            <div className="mt-2 space-y-1 text-xs text-slate-600">
                                                <p className="tabular-nums">
                                                    วันที่: {formatDateTime(record.pickUpDate || record.createTime)}
                                                </p>
                                                <p>
                                                    ผู้ส่ง: <strong className="text-slate-800">{record.srcName || '—'}</strong> ({record.srcPhone || '—'})
                                                </p>
                                                <p>
                                                    ผู้รับ: <strong className="text-slate-800">{record.dstName || '—'}</strong>
                                                </p>
                                            </div>
                                            <div className="mt-3 flex items-center gap-2">
                                                <button
                                                    type="button"
                                                    disabled={printing}
                                                    onClick={() => void handlePrintOrders([record.id])}
                                                    className="flex-1 cursor-pointer rounded-lg bg-[#168579] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                                                >
                                                    {printing ? 'กำลังพิมพ์...' : 'พิมพ์ใบปะหน้า'}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setDetailOrder(record)}
                                                    className="rounded-lg cursor-pointer border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600"
                                                >
                                                    ดูรายละเอียด
                                                </button>
                                            </div>
                                        </div>
                                    )
                                })}
                            </div>

                            <PaginationBar
                                current={receivedList.current}
                                pages={receivedList.pages}
                                total={receivedList.total}
                                loading={loadingReceived}
                                onPageChange={(page) => setReceivedPage(page)}
                            />
                        </>
                    )}
                </section>
            )}

            {/* Tab 4: พัสดุที่คูเรียร์รับแล้ว */}
            {activeTab === 'courier' && (
                <section className="rounded-2xl border border-[#DCE9E7] bg-white p-4 shadow-xs sm:p-6">
                    <div className="border-b border-slate-100 pb-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <h3 className="text-base font-bold text-[#183C43]">
                                    พัสดุที่คูเรียร์รับแล้ว
                                </h3>
                                <p className="text-xs text-slate-500 tabular-nums">
                                    ทั้งหมด {courierList.total.toLocaleString('th-TH')} รายการ
                                </p>
                            </div>
                        </div>

                        {/* Filter Form */}
                        <form
                            onSubmit={(e) => {
                                e.preventDefault()
                                setCourierPage(1)
                                setAppliedCourierFilters({ ...courierFilters })
                            }}
                            className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6"
                        >
                            <input
                                type="text"
                                value={courierFilters.pno}
                                onChange={(e) =>
                                    setCourierFilters((f) => ({
                                        ...f,
                                        pno: normalizeTrackingInput(e.target.value),
                                    }))
                                }
                                placeholder="เลขพัสดุ (pno)"
                                className="rounded-xl border border-[#DCE9E7] bg-[#F4F8F7] px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#168579] focus:bg-white focus:outline-none"
                            />
                            <input
                                type="text"
                                value={courierFilters.srcName}
                                onChange={(e) =>
                                    setCourierFilters((f) => ({ ...f, srcName: e.target.value }))
                                }
                                placeholder="ชื่อผู้ส่ง"
                                className="rounded-xl border border-[#DCE9E7] bg-[#F4F8F7] px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#168579] focus:bg-white focus:outline-none"
                            />
                            <input
                                type="text"
                                value={courierFilters.dstName}
                                onChange={(e) =>
                                    setCourierFilters((f) => ({ ...f, dstName: e.target.value }))
                                }
                                placeholder="ชื่อผู้รับ"
                                className="rounded-xl border border-[#DCE9E7] bg-[#F4F8F7] px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#168579] focus:bg-white focus:outline-none"
                            />
                            <DatePicker
                                value={courierFilters.startDate}
                                onChange={(startDate) =>
                                    setCourierFilters((f) => ({ ...f, startDate }))
                                }
                                placeholder="วันที่เริ่มต้น"
                                ariaLabel="วันที่เริ่มต้น"
                                clearable
                                className="h-9 rounded-xl border-[#DCE9E7] bg-[#F4F8F7] px-3 text-xs text-slate-800"
                            />
                            <DatePicker
                                value={courierFilters.endDate}
                                onChange={(endDate) =>
                                    setCourierFilters((f) => ({ ...f, endDate }))
                                }
                                placeholder="วันที่สิ้นสุด"
                                ariaLabel="วันที่สิ้นสุด"
                                clearable
                                className="h-9 rounded-xl border-[#DCE9E7] bg-[#F4F8F7] px-3 text-xs text-slate-800"
                            />
                            <div className="flex items-center gap-2">
                                <div className="relative">
                                    <select
                                        value={courierFilters.pageSize}
                                        onChange={(e) =>
                                            setCourierFilters((f) => ({
                                                ...f,
                                                pageSize: Number(e.target.value),
                                            }))
                                        }
                                        aria-label="จำนวนรายการต่อหน้า"
                                        className="cursor-pointer appearance-none rounded-xl border border-[#DCE9E7] bg-white py-2 pr-8 pl-3 text-xs font-medium text-slate-700 focus:border-[#168579] focus:outline-none"
                                    >
                                        {PAGE_SIZES.map((size) => (
                                            <option key={size} value={size}>
                                                {size}
                                            </option>
                                        ))}
                                    </select>
                                    <span
                                        className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-2.5 text-slate-400"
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
                                </div>
                                <button
                                    type="submit"
                                    className="flex-1 cursor-pointer rounded-xl bg-[#168579] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#126E65]"
                                >
                                    ค้นหา
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        const reset: CourierFilters = {
                                            pno: '',
                                            srcName: '',
                                            dstName: '',
                                            startDate: '',
                                            endDate: '',
                                            pageSize: 10,
                                        }
                                        setCourierFilters(reset)
                                        setCourierPage(1)
                                        setAppliedCourierFilters(reset)
                                    }}
                                    className="rounded-xl cursor-pointer border border-[#DCE9E7] bg-white px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
                                >
                                    ล้าง
                                </button>
                            </div>
                        </form>
                    </div>

                    {loadingCourier && courierList.records.length === 0 ? (
                        <div className="py-12 text-center text-sm text-slate-400">
                            กำลังโหลดรายการพัสดุ...
                        </div>
                    ) : courierList.records.length === 0 ? (
                        <div className="py-12 text-center text-sm text-slate-400">
                            ไม่พบรายการพัสดุที่คูเรียร์รับแล้ว
                        </div>
                    ) : (
                        <>
                            {/* Desktop Table — ordered: เลขพัสดุ, วันที่, แพลตฟอร์ม, เบอร์โทรผู้ส่ง, ผู้ส่ง, ผู้รับ, ประเภทสินค้า, ดำเนินการ */}
                            <div className="mt-4 hidden overflow-x-auto md:block">
                                <table className="w-full min-w-215 border-collapse text-left text-xs">
                                    <thead>
                                        <tr className="border-b border-[#DCE9E7] bg-[#F4F8F7] text-[11px] font-bold text-[#183C43]">
                                            <th className="px-3 py-3">เลขพัสดุ</th>
                                            <th className="px-3 py-3">วันที่</th>
                                            <th className="px-3 py-3">แพลตฟอร์ม</th>
                                            <th className="px-3 py-3">เบอร์โทรผู้ส่ง</th>
                                            <th className="px-3 py-3">ผู้ส่ง</th>
                                            <th className="px-3 py-3">ผู้รับ</th>
                                            <th className="px-3 py-3">ประเภทสินค้า</th>
                                            <th className="px-3 py-3 text-center">ดำเนินการ</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {courierList.records.map((record) => {
                                            const category = getCategoryLabel(record)
                                            return (
                                                <tr key={record.id} className="transition hover:bg-[#F4F8F7]/60">
                                                    <td className="px-3 py-3 font-semibold text-slate-900 tabular-nums">
                                                        <div className="flex items-center gap-1.5">
                                                            <span>{record.pno}</span>
                                                            <button
                                                                type="button"
                                                                onClick={() => void handleCopyPno(record.pno)}
                                                                className="rounded cursor-pointer p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                                                title="คัดลอกเลขพัสดุ"
                                                            >
                                                                {copiedPno === record.pno ? (
                                                                    <span className="text-[10px] font-semibold text-emerald-600">✓</span>
                                                                ) : (
                                                                    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                                                                        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 17.25v3.375c0 .621-.504 1.125-1.125 1.125h-9.75a1.125 1.125 0 01-1.125-1.125V7.875c0-.621.504-1.125 1.125-1.125H6.75a9.06 9.06 0 011.5.124m7.5 10.376h3.375c.621 0 1.125-.504 1.125-1.125V11.25c0-4.46-3.243-8.161-7.5-8.876a9.06 9.06 0 00-1.5-.124H9.375c-.621 0-1.125.504-1.125 1.125v3.5m7.5 10.375H9.375a1.125 1.125 0 01-1.125-1.125v-9.25m12 6.625v-1.875a3.375 3.375 0 00-3.375-3.375h-1.5a1.125 1.125 0 01-1.125-1.125v-1.5a3.375 3.375 0 00-3.375-3.375H9.75" />
                                                                    </svg>
                                                                )}
                                                            </button>
                                                        </div>
                                                    </td>
                                                    <td className="px-3 py-3 text-slate-600 tabular-nums">
                                                        {formatDateTime(record.updateTime || record.pickUpDate || record.createTime)}
                                                    </td>
                                                    <td className="px-3 py-3">
                                                        <span
                                                            className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-semibold ${getPlatformBadgeClass(
                                                                record.clientName || record.dropOffPlatform,
                                                            )}`}
                                                        >
                                                            {record.clientName || record.dropOffPlatform}
                                                        </span>
                                                    </td>
                                                    <td className="px-3 py-3 text-slate-600 tabular-nums">
                                                        {record.srcPhone || '—'}
                                                    </td>
                                                    <td className="max-w-37.5 truncate px-3 py-3 text-slate-800">
                                                        {record.srcName || '—'}
                                                    </td>
                                                    <td className="max-w-37.5 truncate px-3 py-3 text-slate-800">
                                                        {record.dstName || '—'}
                                                    </td>
                                                    <td className="px-3 py-3">
                                                        <span
                                                            className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-medium ${category.isCod
                                                                ? 'border-amber-200 bg-amber-50 text-amber-800'
                                                                : 'border-slate-200 bg-slate-50 text-slate-700'
                                                                }`}
                                                        >
                                                            {category.label}
                                                        </span>
                                                    </td>
                                                    <td className="px-3 py-3 text-center">
                                                        <button
                                                            type="button"
                                                            onClick={() => setDetailOrder(record)}
                                                            title="ดูรายละเอียด"
                                                            aria-label={`ดูรายละเอียด ${record.pno}`}
                                                            className="inline-flex cursor-pointer rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:border-[#168579] hover:bg-[#E5F3F0] hover:text-[#126E65]"
                                                        >
                                                            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                                                                <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" />
                                                                <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                                            </svg>
                                                        </button>
                                                    </td>
                                                </tr>
                                            )
                                        })}
                                    </tbody>
                                </table>
                            </div>

                            {/* Mobile Cards */}
                            <div className="mt-4 space-y-3 md:hidden">
                                {courierList.records.map((record) => {
                                    const category = getCategoryLabel(record)
                                    return (
                                        <div
                                            key={record.id}
                                            className="rounded-xl border border-[#DCE9E7] bg-white p-3.5"
                                        >
                                            <div className="flex items-start justify-between gap-2">
                                                <div>
                                                    <span className="text-sm font-bold text-slate-900 tabular-nums">
                                                        {record.pno}
                                                    </span>
                                                    <div className="mt-1 flex flex-wrap gap-1.5">
                                                        <span
                                                            className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${getPlatformBadgeClass(
                                                                record.clientName || record.dropOffPlatform,
                                                            )}`}
                                                        >
                                                            {record.clientName || record.dropOffPlatform}
                                                        </span>
                                                        <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-700">
                                                            {category.label}
                                                        </span>
                                                    </div>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => setDetailOrder(record)}
                                                    title="ดูรายละเอียด"
                                                    aria-label={`ดูรายละเอียด ${record.pno}`}
                                                    className="rounded-lg cursor-pointer border border-slate-200 p-2 text-slate-600"
                                                >
                                                    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                                                        <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" />
                                                        <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                                    </svg>
                                                </button>
                                            </div>
                                            <div className="mt-2 space-y-1 text-xs text-slate-600">
                                                <p className="tabular-nums">
                                                    วันที่: {formatDateTime(record.updateTime || record.pickUpDate || record.createTime)}
                                                </p>
                                                <p>
                                                    ผู้ส่ง: <strong className="text-slate-800">{record.srcName || '—'}</strong> ({record.srcPhone || '—'})
                                                </p>
                                                <p>
                                                    ผู้รับ: <strong className="text-slate-800">{record.dstName || '—'}</strong>
                                                </p>
                                            </div>
                                        </div>
                                    )
                                })}
                            </div>

                            <PaginationBar
                                current={courierList.current}
                                pages={courierList.pages}
                                total={courierList.total}
                                loading={loadingCourier}
                                onPageChange={(page) => setCourierPage(page)}
                            />
                        </>
                    )}
                </section>
            )}

            {/* QR Scanner Modal */}
            <QrScannerModal
                open={scannerOpen}
                onClose={() => {
                    setScannerOpen(false)
                    inputRef.current?.focus()
                }}
                onScan={handleQrScan}
            />

            {/* Detail Modal */}
            {detailOrder && (
                <DropOffDetailModal
                    order={detailOrder}
                    onClose={() => setDetailOrder(null)}
                />
            )}
        </div>
    )
}

function PaginationBar({
    current,
    pages,
    total,
    loading,
    onPageChange,
}: {
    current: number
    pages: number
    total: number
    loading: boolean
    onPageChange: (page: number) => void
}) {
    return (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-xs text-slate-600">
            <span className="tabular-nums">
                หน้า <strong className="text-slate-900">{current}</strong> / {pages} (ทั้งหมด{' '}
                {total.toLocaleString('th-TH')} รายการ)
            </span>
            <div className="flex items-center gap-2">
                <button
                    type="button"
                    disabled={loading || current <= 1}
                    onClick={() => onPageChange(current - 1)}
                    className="rounded-lg cursor-pointer border border-[#DCE9E7] bg-white px-3 py-1.5 font-semibold text-slate-700 transition hover:bg-[#F4F8F7] disabled:cursor-not-allowed disabled:opacity-45"
                >
                    ก่อนหน้า
                </button>
                <button
                    type="button"
                    disabled={loading || current >= pages}
                    onClick={() => onPageChange(current + 1)}
                    className="rounded-lg cursor-pointer border border-[#DCE9E7] bg-white px-3 py-1.5 font-semibold text-slate-700 transition hover:bg-[#F4F8F7] disabled:cursor-not-allowed disabled:opacity-45"
                >
                    ถัดไป
                </button>
            </div>
        </div>
    )
}

function DropOffDetailModal({
    order,
    onClose,
}: {
    order: DropOffOrder
    onClose: () => void
}) {
    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose()
        }
        window.addEventListener('keydown', handleKeyDown)
        return () => window.removeEventListener('keydown', handleKeyDown)
    }, [onClose])

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs"
            onClick={onClose}
            role="dialog"
            aria-modal="true"
            aria-label="รายละเอียดพัสดุ Drop-Off"
        >
            <div
                className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#DCE9E7] bg-white shadow-xl"
                onClick={(event) => event.stopPropagation()}
            >
                <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                    <div>
                        <h3 className="text-base font-bold text-[#183C43] tabular-nums">
                            {order.pno}
                        </h3>
                        <p className="text-xs text-slate-500">
                            {order.clientName || order.dropOffPlatform} • Ref: {order.outTradeNo || '—'}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-lg cursor-pointer p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                        aria-label="ปิดรายละเอียด"
                    >
                        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>

                <div className="space-y-4 p-5 text-xs">
                    <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#F4F8F7] p-3.5 sm:grid-cols-4">
                        <div>
                            <p className="text-slate-400">น้ำหนัก</p>
                            <p className="mt-0.5 font-bold text-slate-900 tabular-nums">
                                {formatWeight(order.weight)}
                            </p>
                        </div>
                        <div>
                            <p className="text-slate-400">ขนาด</p>
                            <p className="mt-0.5 font-bold text-slate-900 tabular-nums">
                                {formatDimension(order)}
                            </p>
                        </div>
                        <div>
                            <p className="text-slate-400">รหัสคัดแยก</p>
                            <p className="mt-0.5 font-bold text-slate-900 tabular-nums">
                                {order.sortCode || '—'}
                            </p>
                        </div>
                        <div>
                            <p className="text-slate-400">สาขาปลายทาง</p>
                            <p className="mt-0.5 font-bold text-slate-900">
                                {order.dstStoreName || '—'}
                            </p>
                        </div>
                    </div>

                    <div className="rounded-xl border border-slate-100 p-3.5">
                        <p className="font-bold text-[#183C43]">ข้อมูลผู้ส่ง</p>
                        <p className="mt-1 font-semibold text-slate-800">
                            {order.srcName || '—'} ({order.srcPhone || '—'})
                        </p>
                        <p className="mt-1 text-slate-600">
                            {order.srcDetailAddress ||
                                `${order.srcDistrict} ${order.srcCity} ${order.srcProvince} ${order.srcPostalCode}`}
                        </p>
                    </div>

                    <div className="rounded-xl border border-slate-100 p-3.5">
                        <p className="font-bold text-[#183C43]">ข้อมูลผู้รับ</p>
                        <p className="mt-1 font-semibold text-slate-800">
                            {order.dstName || '—'} {order.dstPhone ? `(${order.dstPhone})` : ''}
                        </p>
                        <p className="mt-1 text-slate-600">
                            {order.dstDetailAddress || ''}{' '}
                            {[order.dstDistrict, order.dstCity, order.dstProvince, order.dstPostalCode]
                                .filter(Boolean)
                                .join(' ')}
                        </p>
                    </div>

                    <div className="grid grid-cols-1 gap-2 text-slate-500 sm:grid-cols-2">
                        <p className="tabular-nums">
                            สร้างรายการ: <span className="text-slate-800">{formatDateTime(order.createTime)}</span>
                        </p>
                        <p className="tabular-nums">
                            รับเข้าระบบ: <span className="text-slate-800">{formatDateTime(order.pickUpDate)}</span>
                        </p>
                    </div>
                </div>
            </div>
        </div>
    )
}
