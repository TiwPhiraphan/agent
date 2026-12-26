import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
    AgreementModal,
    BoxSizeModal,
    CodAccountModal,
    CodItemModal,
    ConfirmModal,
    MoreCatchersModal,
    OrderDetailModal,
    PRODUCT_CATEGORIES,
    RecallOrderModal,
} from '../components/create-order/modals'
import { formatBalance } from '../lib/format'
import { infoStore } from '../stores/info'
import type {
    AddCashCounterResult,
    AddressRecord,
    AddressSearchResult,
    ArticleCategoryItem,
    ArticleCategoryResult,
    CashCounterListRecord,
    CashCounterListResult,
    CashCounterOrderItem,
    CashCounterOrderListResult,
    CheckoutCounterResult,
    CodInfoItem,
    CodInfoResult,
    DeleteCounterOrderResult,
    ExpressSizeItem,
    ExpressSizeListResult,
    FreightOption,
    ParcelItemInput,
    PrintUrlResult,
    QueryCounterPriceResult,
    QueryFreightResult,
    RegionItem,
    RegionSearchResult,
    SaveOrUpdatePkgPayload,
    SaveOrUpdatePkgResult,
    UpdateCounterSenderResult,
    UserCertItem,
    UserCertListResult,
} from '../../worker/types/mysave/create-order'

type CatcherTab = {
    cashCounterId: string
    counterNum: string
    cashIndex: string
    payStatus: number
    senderName?: string
    senderMobile?: string
    totalAmount?: number
    counts?: number
}

type AddressFormState = {
    mobile: string
    name: string
    address: string
    district: string
    city: string
    province: string
    postCode: string
    areaCode: string
    idCardNum?: string
}

const EMPTY_SENDER: AddressFormState = {
    mobile: '',
    name: '',
    address: '',
    district: '',
    city: '',
    province: '',
    postCode: '',
    areaCode: '',
    idCardNum: '',
}

const EMPTY_RECEIVER: AddressFormState = {
    mobile: '',
    name: '',
    address: '',
    district: '',
    city: '',
    province: '',
    postCode: '',
    areaCode: '',
}

const ALLOWED_STEP4_CARRIERS = new Set(['FLASH', 'FLASHFRUIT', 'THAIPOST', 'KEX', 'KERRY'])

const STEP4_COLS_STORAGE_KEY = 'create-order:step4-visible-cols'

const DEFAULT_VISIBLE_COLS = {
    carrier: true,
    shopPrice: true,
    price: true,
    profit: true,
    duration: true,
    cost: true,
    terms: true,
}

type VisibleColsState = typeof DEFAULT_VISIBLE_COLS

function loadVisibleCols(): VisibleColsState {
    try {
        const raw = localStorage.getItem(STEP4_COLS_STORAGE_KEY)
        if (!raw) return DEFAULT_VISIBLE_COLS
        const parsed = JSON.parse(raw) as Partial<VisibleColsState>
        return {
            carrier: parsed.carrier ?? DEFAULT_VISIBLE_COLS.carrier,
            shopPrice: parsed.shopPrice ?? DEFAULT_VISIBLE_COLS.shopPrice,
            price: parsed.price ?? DEFAULT_VISIBLE_COLS.price,
            profit: parsed.profit ?? DEFAULT_VISIBLE_COLS.profit,
            duration: parsed.duration ?? DEFAULT_VISIBLE_COLS.duration,
            cost: parsed.cost ?? DEFAULT_VISIBLE_COLS.cost,
            terms: parsed.terms ?? DEFAULT_VISIBLE_COLS.terms,
        }
    } catch {
        return DEFAULT_VISIBLE_COLS
    }
}

const CATCHER_COLS_STORAGE_KEY = 'create-order:catcher-visible-cols'

const DEFAULT_CATCHER_VISIBLE_COLS = {
    carrier: true,
    tracking: true,
    shopPrice: true,
    price: true,
    cost: false,
    profit: false,
    codAmount: false,
    insuranceAmount: false,
    payStatus: true,
    printStatus: true,
    weight: true,
    size: true,
    receiver: true,
    receiverAddress: true,
    parcelDesc: false,
    createTime: false,
}

type CatcherVisibleColsState = typeof DEFAULT_CATCHER_VISIBLE_COLS

function loadCatcherVisibleCols(): CatcherVisibleColsState {
    try {
        const raw = localStorage.getItem(CATCHER_COLS_STORAGE_KEY)
        if (!raw) return DEFAULT_CATCHER_VISIBLE_COLS
        const parsed = JSON.parse(raw) as Partial<CatcherVisibleColsState>
        return {
            carrier: parsed.carrier ?? DEFAULT_CATCHER_VISIBLE_COLS.carrier,
            tracking: parsed.tracking ?? DEFAULT_CATCHER_VISIBLE_COLS.tracking,
            shopPrice: parsed.shopPrice ?? DEFAULT_CATCHER_VISIBLE_COLS.shopPrice,
            price: parsed.price ?? DEFAULT_CATCHER_VISIBLE_COLS.price,
            cost: parsed.cost ?? DEFAULT_CATCHER_VISIBLE_COLS.cost,
            profit: parsed.profit ?? DEFAULT_CATCHER_VISIBLE_COLS.profit,
            codAmount: parsed.codAmount ?? DEFAULT_CATCHER_VISIBLE_COLS.codAmount,
            insuranceAmount: parsed.insuranceAmount ?? DEFAULT_CATCHER_VISIBLE_COLS.insuranceAmount,
            payStatus: parsed.payStatus ?? DEFAULT_CATCHER_VISIBLE_COLS.payStatus,
            printStatus: parsed.printStatus ?? DEFAULT_CATCHER_VISIBLE_COLS.printStatus,
            weight: parsed.weight ?? DEFAULT_CATCHER_VISIBLE_COLS.weight,
            size: parsed.size ?? DEFAULT_CATCHER_VISIBLE_COLS.size,
            receiver: parsed.receiver ?? DEFAULT_CATCHER_VISIBLE_COLS.receiver,
            receiverAddress: parsed.receiverAddress ?? DEFAULT_CATCHER_VISIBLE_COLS.receiverAddress,
            parcelDesc: parsed.parcelDesc ?? DEFAULT_CATCHER_VISIBLE_COLS.parcelDesc,
            createTime: parsed.createTime ?? DEFAULT_CATCHER_VISIBLE_COLS.createTime,
        }
    } catch {
        return DEFAULT_CATCHER_VISIBLE_COLS
    }
}

function ActionIcon({
    label,
    onClick,
    disabled,
    tone = 'default',
    children,
}: {
    label: string
    onClick: () => void
    disabled?: boolean
    tone?: 'default' | 'primary' | 'danger'
    children: ReactNode
}) {
    const toneClass =
        tone === 'primary'
            ? 'border-[#168579]/30 bg-[#E5F3F0] text-[#168579] hover:bg-[#168579] hover:text-white'
            : tone === 'danger'
                ? 'border-rose-200 bg-rose-50 text-rose-600 hover:border-rose-300 hover:bg-rose-100'
                : 'border-[#DCE9E7] bg-white text-slate-600 hover:border-[#B6D8D3] hover:bg-[#F4F8F7] hover:text-[#183C43]'

    return (
        <button
            type="button"
            onClick={onClick}
            disabled={disabled}
            title={label}
            aria-label={label}
            className={`inline-flex size-8 items-center justify-center rounded-lg border transition disabled:cursor-not-allowed disabled:opacity-40 ${toneClass}`}
        >
            {children}
        </button>
    )
}

function sanitizePhone(value: string): string {
    return value.replace(/\D/g, '')
}

function withAutoPrint(url: string, shouldAutoPrint: boolean): string {
    if (!shouldAutoPrint || !url || url.includes('autoPrint=')) return url
    return `${url}${url.includes('?') ? '&' : '?'}autoPrint=true`
}

function formatRegionLabel(item: {
    district: string
    city: string
    province: string
    postCode?: string
    zipCode?: string
}): string {
    const zip = item.postCode || item.zipCode || ''
    if (!item.district && !item.city && !item.province) return ''
    return `${item.district} - ${item.city} - ${item.province} - ${zip}`
}

function calcUserTotal(f: FreightOption): number {
    return (
        Number(f.userFreightFee || 0) +
        Number(f.userFuelFee || 0) +
        Number(f.userRemoteServiceFee || 0) +
        Number(f.userSpeedFee || 0) +
        Number(f.userCodServiceFee || 0) +
        Number(f.userCodServiceTaxFee || 0) +
        Number(f.userInsuranceFee || 0) +
        Number(f.userInsuranceTaxFee || 0)
    )
}

function calcAgentTotal(f: FreightOption): number {
    return (
        Number(f.agentFreightFee || 0) +
        Number(f.agentFuelFee || 0) +
        Number(f.agentRemoteServiceFee || 0) +
        Number(f.agentSpeedFee || 0) +
        Number(f.agentCodServiceFee || 0) +
        Number(f.agentCodServiceTaxFee || 0) +
        Number(f.agentInsuranceFee || 0) +
        Number(f.agentInsuranceTaxFee || 0)
    )
}

function RegionAutocomplete({
    valueLabel,
    onSelect,
    disabled,
    placeholder = 'ค้นหาด้วยรหัสไปรษณีย์ หรือ ตำบล / อำเภอ / จังหวัด',
}: {
    valueLabel: string
    onSelect: (region: RegionItem) => void
    disabled?: boolean
    placeholder?: string
}) {
    const [query, setQuery] = useState(valueLabel)
    const [open, setOpen] = useState(false)
    const [items, setItems] = useState<RegionItem[]>([])
    const [loading, setLoading] = useState(false)
    const wrapperRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        setQuery(valueLabel)
    }, [valueLabel])

    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
                setOpen(false)
            }
        }
        document.addEventListener('mousedown', handler)
        return () => document.removeEventListener('mousedown', handler)
    }, [])

    useEffect(() => {
        if (!open) return
        const q = query.trim()
        if (q.length < 2 || q === valueLabel) {
            return
        }
        const timer = setTimeout(async () => {
            setLoading(true)
            try {
                const res = await fetch(`/api/mysave/region-search?searchKey=${encodeURIComponent(q)}`, {
                    credentials: 'include',
                })
                const json = (await res.json()) as RegionSearchResult
                if (json.code === 200 && Array.isArray(json.data)) {
                    setItems(json.data.slice(0, 30))
                }
            } catch {
                // ignore
            } finally {
                setLoading(false)
            }
        }, 280)
        return () => clearTimeout(timer)
    }, [query, open, valueLabel])

    return (
        <div ref={wrapperRef} className="relative">
            <input
                type="text"
                disabled={disabled}
                value={query}
                onFocus={() => setOpen(true)}
                onChange={(e) => {
                    setQuery(e.target.value)
                    setOpen(true)
                }}
                placeholder={placeholder}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-800 outline-none focus:border-[#168579] disabled:bg-slate-100 disabled:text-slate-500"
            />
            {open && !disabled && query.trim().length >= 2 && query.trim() !== valueLabel && (
                <div className="absolute z-30 mt-1 max-h-60 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
                    {loading ? (
                        <div className="px-3 py-2.5 text-xs text-slate-500">กำลังค้นหาพื้นที่...</div>
                    ) : items.length === 0 ? (
                        <div className="px-3 py-2.5 text-xs text-slate-500">ไม่พบพื้นที่บริการ</div>
                    ) : (
                        items.map((r) => (
                            <button
                                key={r.id}
                                type="button"
                                onClick={() => {
                                    onSelect(r)
                                    setQuery(formatRegionLabel(r))
                                    setOpen(false)
                                }}
                                className="flex w-full items-center justify-between border-b border-slate-50 px-3 py-2 text-left text-xs hover:bg-[#F4F8F7] last:border-b-0"
                            >
                                <span className="font-medium text-slate-800">
                                    ต.{r.district} อ.{r.city} จ.{r.province}
                                </span>
                                <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 font-semibold tabular-nums text-slate-600">
                                    {r.zipCode}
                                </span>
                            </button>
                        ))
                    )}
                </div>
            )}
        </div>
    )
}

export default function CreateOrderPage() {
    // Catchers
    const [catchers, setCatchers] = useState<CatcherTab[]>([])
    const [activeCatcherId, setActiveCatcherId] = useState<string>('')
    const [catcherLoading, setCatcherLoading] = useState(false)
    const [catcherSearch, setCatcherSearch] = useState('')
    const [catcherOrders, setCatcherOrders] = useState<CashCounterOrderItem[]>([])
    const [catcherPayStatus, setCatcherPayStatus] = useState<number>(1)
    const [catcherSenderSaved, setCatcherSenderSaved] = useState<boolean>(false)
    const [counterPrice, setCounterPrice] = useState<QueryCounterPriceResult['data'] | null>(null)

    // Step 1: Sender
    const [sender, setSender] = useState<AddressFormState>(EMPTY_SENDER)
    const [senderDropdownOpen, setSenderDropdownOpen] = useState(false)
    const [senderAddresses, setSenderAddresses] = useState<AddressRecord[]>([])
    const [senderCerts, setSenderCerts] = useState<UserCertItem[]>([])
    const [senderSearching, setSenderSearching] = useState(false)
    const senderBoxRef = useRef<HTMLDivElement>(null)

    // Step 2: Receiver
    const [receiver, setReceiver] = useState<AddressFormState>(EMPTY_RECEIVER)
    const [keepReceiver, setKeepReceiver] = useState(false)
    const [recDropdownOpen, setRecDropdownOpen] = useState(false)
    const [recAddresses, setRecAddresses] = useState<AddressRecord[]>([])
    const [recSearching, setRecSearching] = useState(false)
    const recBoxRef = useRef<HTMLDivElement>(null)

    // Step 3: Parcel
    const [categories, setCategories] = useState<ArticleCategoryItem[]>([])
    const [boxSizes, setBoxSizes] = useState<ExpressSizeItem[]>([])
    const [boxSizesTotal, setBoxSizesTotal] = useState(0)
    const [keepParcelBasics, setKeepParcelBasics] = useState(false)
    const [parcelCategory, setParcelCategory] = useState<number>(2) // ของใช้
    const [width, setWidth] = useState<string>('')
    const [length, setLength] = useState<string>('')
    const [height, setHeight] = useState<string>('')
    const [weight, setWeight] = useState<string>('')
    const [codAmount, setCodAmount] = useState<string>('')
    const [parcelDesc, setParcelDesc] = useState<string>('')
    const [hasInsurance, setHasInsurance] = useState(false)
    const [parcelPrice, setParcelPrice] = useState<string>('')
    const [confirmCondition, setConfirmCondition] = useState(false)
    const [isSpeed, setIsSpeed] = useState(false)
    const [acceptSpeedTerms, setAcceptSpeedTerms] = useState(false)
    const [codItem, setCodItem] = useState<ParcelItemInput>({
        name: 'อื่นๆ',
        category: 'ของใช้',
        amount: '0',
        size: 'M',
        color: 'ดำ',
        weight: '0',
        count: '1',
    })
    const [codItemCustomized, setCodItemCustomized] = useState(false)

    // Edit mode (for unpaid order in catcher)
    const [editingOrderId, setEditingOrderId] = useState<string | null>(null)

    // Step 4: Calculate price
    const [calculating, setCalculating] = useState(false)
    const [freightList, setFreightList] = useState<FreightOption[]>([])
    const [calculatedInputKey, setCalculatedInputKey] = useState<string>('')
    const [addingExpressCode, setAddingExpressCode] = useState<string | null>(null)
    const [visibleCols, setVisibleCols] = useState<VisibleColsState>(() => loadVisibleCols())
    const [colDropdownOpen, setColDropdownOpen] = useState(false)
    const [colDropUp, setColDropUp] = useState(false)
    const colDropdownRef = useRef<HTMLDivElement>(null)
    const [catcherVisibleCols, setCatcherVisibleCols] = useState<CatcherVisibleColsState>(() =>
        loadCatcherVisibleCols(),
    )
    const [catcherColDropdownOpen, setCatcherColDropdownOpen] = useState(false)
    const [catcherColDropUp, setCatcherColDropUp] = useState(false)
    const catcherColDropdownRef = useRef<HTMLDivElement>(null)

    const step4InputKey = useMemo(
        () =>
            JSON.stringify({
                receiver,
                parcelCategory,
                width,
                length,
                height,
                weight,
                codAmount,
                parcelDesc,
                hasInsurance,
                parcelPrice,
                isSpeed,
                acceptSpeedTerms,
            }),
        [
            receiver,
            parcelCategory,
            width,
            length,
            height,
            weight,
            codAmount,
            parcelDesc,
            hasInsurance,
            parcelPrice,
            isSpeed,
            acceptSpeedTerms,
        ],
    )

    const activeFreightList = calculatedInputKey === step4InputKey ? freightList : []

    // Modals & notifications
    const [boxModalOpen, setBoxModalOpen] = useState(false)
    const [codModalOpen, setCodModalOpen] = useState(false)
    const [codAccountModal, setCodAccountModal] = useState<{
        carrier: FreightOption
        accounts: CodInfoItem[]
    } | null>(null)
    const [confirmModal, setConfirmModal] = useState<{
        title: string
        description: string
        confirmLabel: string
        tone: 'primary' | 'danger'
        onConfirm: () => Promise<void>
    } | null>(null)
    const [confirmLoading, setConfirmLoading] = useState(false)
    const [moreCatchersOpen, setMoreCatchersOpen] = useState(false)
    const [agreementModal, setAgreementModal] = useState<{ title: string; html: string } | null>(null)
    const [detailOrder, setDetailOrder] = useState<CashCounterOrderItem | null>(null)
    const [recallOrder, setRecallOrder] = useState<CashCounterOrderItem | null>(null)
    const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
    const [checkingOut, setCheckingOut] = useState(false)
    const [printingAction, setPrintingAction] = useState<string | null>(null)

    // Refs for syncing Catcher desktop table row heights (like /parcels)
    const dataHeaderRowRef = useRef<HTMLTableRowElement | null>(null)
    const actionHeaderRowRef = useRef<HTMLTableRowElement | null>(null)
    const dataRowRefs = useRef<(HTMLTableRowElement | null)[]>([])
    const actionRowRefs = useRef<(HTMLTableRowElement | null)[]>([])

    useEffect(() => {
        const syncRowHeights = () => {
            const dh = dataHeaderRowRef.current
            const ah = actionHeaderRowRef.current
            if (dh && ah) {
                dh.style.height = 'auto'
                ah.style.height = 'auto'
                const maxH = Math.max(dh.getBoundingClientRect().height, ah.getBoundingClientRect().height, 48)
                dh.style.height = `${maxH}px`
                ah.style.height = `${maxH}px`
            }
            for (let i = 0; i < catcherOrders.length; i += 1) {
                const dr = dataRowRefs.current[i]
                const ar = actionRowRefs.current[i]
                if (!dr || !ar) continue
                dr.style.height = 'auto'
                ar.style.height = 'auto'
                const maxH = Math.max(dr.getBoundingClientRect().height, ar.getBoundingClientRect().height, 56)
                dr.style.height = `${maxH}px`
                ar.style.height = `${maxH}px`
            }
        }
        syncRowHeights()
        const observer = new ResizeObserver(syncRowHeights)
        if (dataHeaderRowRef.current) observer.observe(dataHeaderRowRef.current)
        dataRowRefs.current.forEach((row) => {
            if (row) observer.observe(row)
        })
        return () => observer.disconnect()
    }, [catcherOrders, catcherVisibleCols])

    const showToast = useCallback((type: 'success' | 'error', text: string) => {
        setToast({ type, text })
    }, [])

    useEffect(() => {
        if (!toast) return
        const t = setTimeout(() => setToast(null), 4500)
        return () => clearTimeout(t)
    }, [toast])

    useEffect(() => {
        try {
            localStorage.setItem(STEP4_COLS_STORAGE_KEY, JSON.stringify(visibleCols))
        } catch {
            // ignore storage errors
        }
    }, [visibleCols])

    useEffect(() => {
        try {
            localStorage.setItem(CATCHER_COLS_STORAGE_KEY, JSON.stringify(catcherVisibleCols))
        } catch {
            // ignore storage errors
        }
    }, [catcherVisibleCols])

    // Close dropdowns on outside click
    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (senderBoxRef.current && !senderBoxRef.current.contains(e.target as Node)) {
                setSenderDropdownOpen(false)
            }
            if (recBoxRef.current && !recBoxRef.current.contains(e.target as Node)) {
                setRecDropdownOpen(false)
            }
            if (colDropdownRef.current && !colDropdownRef.current.contains(e.target as Node)) {
                setColDropdownOpen(false)
            }
            if (catcherColDropdownRef.current && !catcherColDropdownRef.current.contains(e.target as Node)) {
                setCatcherColDropdownOpen(false)
            }
        }
        document.addEventListener('mousedown', handler)
        return () => document.removeEventListener('mousedown', handler)
    }, [])

    // Load article categories & initial box sizes
    useEffect(() => {
        fetch('/api/mysave/article-category', { credentials: 'include' })
            .then((r) => r.json() as Promise<ArticleCategoryResult>)
            .then((json) => {
                if (json.code === 200 && Array.isArray(json.data) && json.data.length > 0) {
                    setCategories(json.data)
                }
            })
            .catch(() => { })

        fetch('/api/mysave/express-size/list', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ pageIndex: 1, pageSize: 10, total: 0, sizeDescribe: '' }),
        })
            .then((r) => r.json() as Promise<ExpressSizeListResult>)
            .then((json) => {
                if (json.code === 200 && json.data) {
                    setBoxSizes(json.data.records ?? [])
                    setBoxSizesTotal(json.data.total ?? 0)
                }
            })
            .catch(() => { })
    }, [])

    const categoryOptions = useMemo(() => {
        if (categories.length > 0) {
            return categories.map((c) => ({ code: Number(c.code), name: c.name }))
        }
        return PRODUCT_CATEGORIES
    }, [categories])

    const selectedCategoryName = useMemo(() => {
        return categoryOptions.find((c) => c.code === parcelCategory)?.name ?? 'อื่นๆ'
    }, [categoryOptions, parcelCategory])

    // Keep codItem synced with category, codAmount, weight
    useEffect(() => {
        setCodItem((prev) => ({
            ...prev,
            category: selectedCategoryName,
            amount: codAmount || '0',
            weight: weight || '0',
        }))
    }, [selectedCategoryName, codAmount, weight])

    const loadCatcherData = useCallback(
        async (cashCounterId: string, searchWord = '') => {
            if (!cashCounterId) return
            setCatcherLoading(true)
            try {
                const [orderRes, priceRes] = await Promise.all([
                    fetch('/api/mysave/cashcounter/order-list', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'include',
                        body: JSON.stringify({ cashCounterId, searchWord }),
                    }).then((r) => r.json() as Promise<CashCounterOrderListResult>),
                    fetch('/api/mysave/cashcounter/query-price', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'include',
                        body: JSON.stringify({ cashCounterId, counterOrderIdList: [] }),
                    }).then((r) => r.json() as Promise<QueryCounterPriceResult>),
                ])

                if (orderRes.code === 200 && orderRes.data) {
                    const entity = orderRes.data.agentCashCounterEntity
                    const orders = orderRes.data.cashCounterOrderList ?? []
                    setCatcherOrders(orders)
                    const resolvedPayStatus = entity.payStatus === 2 ? 2 : 1
                    setCatcherPayStatus(resolvedPayStatus)

                    const isEmptyCatcher = orders.length === 0 && !searchWord.trim()
                    const hasSavedSender = !isEmptyCatcher && Boolean(entity.senderMobile && entity.senderName)
                    setCatcherSenderSaved(hasSavedSender)
                    if (hasSavedSender) {
                        setSender({
                            mobile: sanitizePhone(entity.senderMobile),
                            name: entity.senderName,
                            address: entity.senderAddress,
                            district: entity.senderDistrict,
                            city: entity.senderCity,
                            province: entity.senderProvince,
                            postCode: entity.senderPostCode,
                            areaCode: entity.senderAreaCode,
                            idCardNum: entity.senderTaxNum,
                        })
                    } else if (isEmptyCatcher) {
                        setSender(EMPTY_SENDER)
                        setCounterPrice(null)
                        setEditingOrderId(null)
                    }

                    const totalAmt = orders.reduce((sum, o) => sum + Number(o.userPayFee || 0), 0)
                    setCatchers((prev) =>
                        prev.map((c) =>
                            c.cashCounterId === cashCounterId
                                ? {
                                    ...c,
                                    payStatus: resolvedPayStatus,
                                    senderName: isEmptyCatcher ? '' : entity.senderName || c.senderName,
                                    senderMobile: isEmptyCatcher ? '' : entity.senderMobile || c.senderMobile,
                                    totalAmount: totalAmt,
                                    counts: orders.length,
                                }
                                : c,
                        ),
                    )
                }
                if (priceRes.code === 200 && priceRes.data) {
                    setCounterPrice(priceRes.data)
                }
            } catch {
                showToast('error', 'ไม่สามารถโหลดข้อมูล Catcher ได้')
            } finally {
                setCatcherLoading(false)
            }
        },
        [showToast],
    )

    const createNewCatcher = useCallback(
        async (resetSenderForm = true) => {
            try {
                const res = await fetch('/api/mysave/cashcounter/add', {
                    method: 'POST',
                    credentials: 'include',
                })
                const json = (await res.json()) as AddCashCounterResult
                if (json.code === 200 && json.data?.cashCounterId) {
                    const newTab: CatcherTab = {
                        cashCounterId: json.data.cashCounterId,
                        counterNum: json.data.counterNum,
                        cashIndex: json.data.cashCounterListVO?.cashIndex ?? '1',
                        payStatus: 1,
                        counts: 0,
                    }
                    // Keep latest 3 + optional 4th slot
                    setCatchers((prev) => {
                        const latestThree = [newTab, ...prev.slice(0, 2)]
                        return prev[3] ? [...latestThree, prev[3]] : latestThree
                    })
                    setActiveCatcherId(newTab.cashCounterId)
                    setCatcherOrders([])
                    setCatcherPayStatus(1)
                    setCatcherSenderSaved(false)
                    setCounterPrice(null)
                    setEditingOrderId(null)
                    setFreightList([])
                    if (resetSenderForm) {
                        setSender(EMPTY_SENDER)
                    }
                    return newTab.cashCounterId
                } else {
                    showToast('error', json.msg || 'ไม่สามารถสร้าง Catcher ใหม่ได้')
                }
            } catch {
                showToast('error', 'ไม่สามารถเชื่อมต่อเพื่อสร้าง Catcher ได้')
            }
            return null
        },
        [showToast],
    )

    // Load up to 3 latest catchers from Mysave server on mount (keep latest always at index 0)
    useEffect(() => {
        let cancelled = false
        async function initCatchers() {
            try {
                const res = (await fetch('/api/mysave/cashcounter/list', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify({ pageIndex: 1, pageSize: 3 }),
                }).then((r) => r.json())) as CashCounterListResult

                if (cancelled) return

                if (res.code === 200 && Array.isArray(res.data?.records) && res.data.records.length > 0) {
                    const tabs: CatcherTab[] = res.data.records.slice(0, 3).map((r) => ({
                        cashCounterId: r.id,
                        counterNum: r.id,
                        cashIndex: r.cashIndex,
                        payStatus: r.payStatus,
                        senderName: (r.senderName || r.srcName || '').trim(),
                        senderMobile: (r.senderMobile || r.srcPhone || '').trim(),
                        totalAmount: r.cashAmount ?? undefined,
                        counts: r.counts ?? undefined,
                    }))
                    setCatchers(tabs)
                    const firstId = tabs[0].cashCounterId
                    setActiveCatcherId(firstId)
                    void loadCatcherData(firstId)
                    return
                }
            } catch {
                // fallback to creating a new catcher
            }
            if (!cancelled) {
                void createNewCatcher(false)
            }
        }
        void initCatchers()
        return () => {
            cancelled = true
        }
    }, [createNewCatcher, loadCatcherData])

    const handleSwitchCatcher = (tab: CatcherTab) => {
        if (tab.cashCounterId === activeCatcherId) return
        setActiveCatcherId(tab.cashCounterId)
        setCatcherPayStatus(tab.payStatus === 2 ? 2 : 1)
        setSender(EMPTY_SENDER)
        setEditingOrderId(null)
        setFreightList([])
        void loadCatcherData(tab.cashCounterId)
    }

    const handleSelectMoreCatcher = (r: CashCounterListRecord) => {
        const existingIdx = catchers.findIndex((c) => c.cashCounterId === r.id)
        if (existingIdx !== -1) {
            handleSwitchCatcher(catchers[existingIdx])
            return
        }
        const newTab: CatcherTab = {
            cashCounterId: r.id,
            counterNum: r.id,
            cashIndex: r.cashIndex,
            payStatus: r.payStatus,
            senderName: (r.senderName || r.srcName || '').trim(),
            senderMobile: (r.senderMobile || r.srcPhone || '').trim(),
            totalAmount: r.cashAmount ?? undefined,
            counts: r.counts ?? undefined,
        }
        // Keep the 3 latest tabs and put the selected bill in slot 4 (index 3)
        setCatchers((prev) => [...prev.slice(0, 3), newTab])
        setActiveCatcherId(newTab.cashCounterId)
        setSender(EMPTY_SENDER)
        setEditingOrderId(null)
        setFreightList([])
        void loadCatcherData(newTab.cashCounterId)
    }

    const handleRemoveCatcherTab = (cashCounterId: string) => {
        // Keep the latest bill (index 0) pinned
        if (catchers[0]?.cashCounterId === cashCounterId) return
        setCatchers((prev) => {
            const filtered = prev.filter((c) => c.cashCounterId !== cashCounterId)
            if (activeCatcherId === cashCounterId && filtered.length > 0) {
                const nextTab = filtered[0]
                setActiveCatcherId(nextTab.cashCounterId)
                setSender(EMPTY_SENDER)
                void loadCatcherData(nextTab.cashCounterId)
            }
            return filtered
        })
    }

    // Sender mobile search (> 6 digits)
    useEffect(() => {
        const q = sender.mobile.trim()
        if (!senderDropdownOpen || q.length <= 6) {
            setSenderAddresses([])
            setSenderCerts([])
            return
        }
        const timer = setTimeout(async () => {
            setSenderSearching(true)
            try {
                const [addrRes, certRes] = await Promise.all([
                    fetch('/api/mysave/address-search', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'include',
                        body: JSON.stringify({ mobile: q, pageIndex: 1, pageSize: 10, type: 0 }),
                    }).then((r) => r.json() as Promise<AddressSearchResult>),
                    fetch(`/api/mysave/user-cert-list?mobile=${encodeURIComponent(q)}`, {
                        credentials: 'include',
                    }).then((r) => r.json() as Promise<UserCertListResult>),
                ])
                setSenderAddresses(addrRes.code === 200 ? (addrRes.data?.records ?? []) : [])
                setSenderCerts(certRes.code === 200 && Array.isArray(certRes.data) ? certRes.data : [])
            } catch {
                // ignore
            } finally {
                setSenderSearching(false)
            }
        }, 300)
        return () => clearTimeout(timer)
    }, [sender.mobile, senderDropdownOpen])

    // Receiver mobile search (> 6 digits)
    useEffect(() => {
        const q = receiver.mobile.trim()
        if (!recDropdownOpen || q.length <= 6) {
            setRecAddresses([])
            return
        }
        const timer = setTimeout(async () => {
            setRecSearching(true)
            try {
                const addrRes = (await fetch('/api/mysave/address-search', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify({ mobile: q, pageIndex: 1, pageSize: 10, type: 1 }),
                }).then((r) => r.json())) as AddressSearchResult
                setRecAddresses(addrRes.code === 200 ? (addrRes.data?.records ?? []) : [])
            } catch {
                // ignore
            } finally {
                setRecSearching(false)
            }
        }, 300)
        return () => clearTimeout(timer)
    }, [receiver.mobile, recDropdownOpen])

    const selectSenderRecord = (rec: AddressRecord) => {
        const matchedCert = senderCerts.find((c) => c.senderMobile === rec.mobile) ?? senderCerts[0]
        setSender({
            mobile: sanitizePhone(rec.mobile),
            name: rec.name,
            address: rec.adress,
            district: rec.district,
            city: rec.city,
            province: rec.province,
            postCode: rec.postcode,
            areaCode: rec.areaCode,
            idCardNum: matchedCert?.idCardNum || matchedCert?.companyTaxCode || sender.idCardNum || '',
        })
        setSenderDropdownOpen(false)
    }

    const selectReceiverRecord = (rec: AddressRecord) => {
        setReceiver({
            mobile: sanitizePhone(rec.mobile),
            name: rec.name,
            address: rec.adress,
            district: rec.district,
            city: rec.city,
            province: rec.province,
            postCode: rec.postcode,
            areaCode: rec.areaCode,
        })
        setRecDropdownOpen(false)
    }

    const isCatcherLocked = catcherPayStatus === 2

    const validateBeforeCalculate = (): string | null => {
        if (isCatcherLocked) return 'Catcher นี้ชำระเงินแล้ว กรุณาสร้าง Catcher ใหม่'
        if (!sender.mobile.trim() || !sender.name.trim() || !sender.postCode || !sender.address.trim()) {
            return 'กรุณากรอกข้อมูลผู้ส่ง (STEP 1) ให้ครบถ้วน'
        }
        if (!sender.idCardNum?.trim()) {
            return 'กรุณากรอกเลขบัตรประชาชนผู้ส่ง (STEP 1)'
        }
        if (!receiver.mobile.trim() || !receiver.name.trim() || !receiver.postCode || !receiver.address.trim()) {
            return 'กรุณากรอกข้อมูลผู้รับ (STEP 2) ให้ครบถ้วน'
        }
        const w = Number(width)
        const l = Number(length)
        const h = Number(height)
        const wt = Number(weight)
        if (!Number.isFinite(w) || w <= 0 || !Number.isFinite(l) || l <= 0 || !Number.isFinite(h) || h <= 0) {
            return 'กรุณากรอกขนาดพัสดุ (กว้าง × ยาว × สูง) ให้ถูกต้อง'
        }
        if (!Number.isFinite(wt) || wt <= 0) {
            return 'กรุณากรอกน้ำหนักพัสดุให้ถูกต้อง'
        }
        const codVal = Number(codAmount || 0)
        if (codVal > 0 && (!codItem.name.trim() || Number(codItem.count) < 1)) {
            return 'กรุณาระบุข้อมูลสินค้าสำหรับยอด COD'
        }
        if (hasInsurance && (!Number.isFinite(Number(parcelPrice)) || Number(parcelPrice) <= 0)) {
            return 'กรุณาระบุมูลค่าประกันพัสดุ'
        }
        if (!confirmCondition) {
            return 'กรุณายืนยันว่าพัสดุมีสภาพสมบูรณ์และยอมรับเงื่อนไขคุ้มครองพัสดุ'
        }
        if (isSpeed && !acceptSpeedTerms) {
            return 'กรุณายอมรับเงื่อนไขบริการ Speed'
        }
        return null
    }

    const handleCalculatePrice = async () => {
        const err = validateBeforeCalculate()
        if (err) {
            showToast('error', err)
            return
        }
        const requestKey = step4InputKey
        setCalculating(true)
        try {
            const res = await fetch('/api/mysave/freight/query', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    srcUserName: sender.name.trim(),
                    srcUserMobile: sender.mobile.trim(),
                    srcAddress: sender.address.trim(),
                    srcDistrict: sender.district,
                    srcCity: sender.city,
                    srcProvince: sender.province,
                    srcAreaCode: sender.areaCode,
                    srcPostCode: sender.postCode,
                    recUserName: receiver.name.trim(),
                    recUserMobile: receiver.mobile.trim(),
                    recAddress: receiver.address.trim(),
                    recDistrict: receiver.district,
                    recCity: receiver.city,
                    recProvince: receiver.province,
                    recAreaCode: receiver.areaCode,
                    recPostCode: receiver.postCode,
                    weight: Number(weight),
                    width: Number(width),
                    height: Number(height),
                    length: Number(length),
                    parcelType: 0,
                    parcelCategory,
                    parcelDesc: parcelDesc.trim(),
                    codAmount: Number(codAmount || 0) > 0 ? codAmount : 0,
                    parcelPrice: hasInsurance ? parcelPrice : '',
                    ...(isSpeed ? { isSpeed: true } : {}),
                }),
            })
            const json = (await res.json()) as QueryFreightResult
            if (json.code === 200 && Array.isArray(json.data)) {
                const filtered = json.data.filter((f) =>
                    ALLOWED_STEP4_CARRIERS.has((f.expressCode ?? '').trim().toUpperCase()),
                )
                setFreightList(filtered)
                setCalculatedInputKey(requestKey)
                if (filtered.length === 0) {
                    showToast('error', 'ไม่พบขนส่งที่รองรับเส้นทาง/เงื่อนไขนี้')
                }
            } else {
                showToast('error', json.msg || 'ไม่สามารถคำนวณราคาได้')
            }
        } catch {
            showToast('error', 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์เพื่อคำนวณราคาได้')
        } finally {
            setCalculating(false)
        }
    }

    const handleAddOrderToCatcher = async (carrier: FreightOption) => {
        if (!carrier.canChoose || isCatcherLocked || addingExpressCode) return
        const err = validateBeforeCalculate()
        if (err) {
            showToast('error', err)
            return
        }
        if (!activeCatcherId) {
            showToast('error', 'ไม่พบรหัส Catcher')
            return
        }

        setAddingExpressCode(carrier.expressCode)
        try {
            // 1. Send sender to catcher automatically if not yet saved on server
            if (!catcherSenderSaved) {
                const senderRes = (await fetch('/api/mysave/cashcounter/update-sender', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify({
                        cashCounterId: activeCatcherId,
                        senderName: sender.name.trim(),
                        senderMobile: sender.mobile.trim(),
                        senderAddress: sender.address.trim(),
                        senderDistrict: sender.district,
                        senderCity: sender.city,
                        senderProvince: sender.province,
                        senderPostCode: sender.postCode,
                        senderAreaCode: sender.areaCode,
                        senderTaxNum: sender.idCardNum?.trim() ?? '',
                        senderCertType: 1,
                        senderPct: `${sender.district}-${sender.city}-${sender.province}-${sender.postCode}`,
                    }),
                }).then((r) => r.json())) as UpdateCounterSenderResult
                if (senderRes.code === 200) {
                    setCatcherSenderSaved(true)
                }
            }

            // 2. If COD > 0, resolve COD account info for this carrier and ask user to confirm
            const codVal = Number(codAmount || 0)
            if (codVal > 0) {
                const qs = new URLSearchParams({
                    mobile: sender.mobile.trim(),
                    expressCode: carrier.expressCode,
                    codAmount: String(codVal),
                    pkgLength: length,
                    pkgWidth: width,
                    pkgHeight: height,
                    pkgWeight: weight,
                    destDistrict: receiver.district,
                    destCity: receiver.city,
                    destProvince: receiver.province,
                    destPostCode: receiver.postCode,
                })
                const codRes = (await fetch(`/api/mysave/cod-info?${qs.toString()}`, {
                    credentials: 'include',
                }).then((r) => r.json())) as CodInfoResult
                if (codRes.code === 200 && Array.isArray(codRes.data) && codRes.data.length > 0) {
                    setAddingExpressCode(null)
                    setCodAccountModal({ carrier, accounts: codRes.data })
                    return
                }
                showToast(
                    'error',
                    codRes.msg || `เบอร์ผู้ส่งยังไม่ได้ลงทะเบียน COD กับขนส่ง ${carrier.expressName}`,
                )
                setAddingExpressCode(null)
                return
            }

            await submitOrderToCatcher(carrier, '0', '')
        } catch {
            showToast('error', 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้')
            setAddingExpressCode(null)
        }
    }

    const submitOrderToCatcher = async (
        carrier: FreightOption,
        codInfoId: string,
        codAccountId: string,
    ) => {
        setAddingExpressCode(carrier.expressCode)
        try {
            const codVal = Number(codAmount || 0)
            // 3. Save or update pkg in catcher
            const insuranceCompanyId = hasInsurance
                ? carrier.insuranceCompanyId ||
                carrier.insuranceCompanyList?.[0]?.insuranceCompanyId ||
                '0'
                : '0'

            const payload: SaveOrUpdatePkgPayload = {
                ...(editingOrderId ? { id: editingOrderId, reference: 1, customerNo: '' } : {}),
                expressCode: carrier.expressCode,
                expressId: carrier.expressId,
                srcUserName: sender.name.trim(),
                srcUserMobile: sender.mobile.trim(),
                srcAddress: sender.address.trim(),
                srcDistrict: sender.district,
                srcCity: sender.city,
                srcProvince: sender.province,
                srcAreaCode: sender.areaCode,
                srcPostCode: sender.postCode,
                idCardNum: sender.idCardNum?.trim() ?? '',
                recUserName: receiver.name.trim(),
                recUserMobile: receiver.mobile.trim(),
                recAddress: receiver.address.trim(),
                recDistrict: receiver.district,
                recCity: receiver.city,
                recProvince: receiver.province,
                recAreaCode: receiver.areaCode,
                recPostCode: receiver.postCode,
                weight: Number(weight),
                length: Number(length),
                width: Number(width),
                height: Number(height),
                fuelFee: carrier.fuelFee || 0,
                parcelType: carrier.parcelType ?? 1,
                parcelCategory,
                parcelDesc: parcelDesc.trim(),
                codAmount: codVal > 0 ? String(codVal) : 0,
                parcelPrice: hasInsurance ? parcelPrice : 0,
                ...(isSpeed ? { isSpeed: true } : {}),
                codInfoId,
                ...(codAccountId ? { codAccountId } : {}),
                insuranceCompanyId,
                userFreightDiscountId: '0',
                batchNum: '0',
                prizeCode: '',
                cashCounterId: activeCatcherId,
                parcelItems:
                    codVal > 0
                        ? [
                            {
                                name: codItem.name.trim() || 'อื่นๆ',
                                category: selectedCategoryName,
                                amount: String(codVal),
                                size: codItem.size || 'M',
                                color: codItem.color.trim() || 'ดำ',
                                weight: String(weight),
                                count: String(codItem.count || '1'),
                            },
                        ]
                        : [],
                certificateImages: [],
                type: 1,
            }

            const saveRes = (await fetch('/api/mysave/cashcounter/save-pkg', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify(payload),
            }).then((r) => r.json())) as SaveOrUpdatePkgResult

            if (saveRes.code === 200 && saveRes.data) {
                showToast(
                    'success',
                    editingOrderId
                        ? `แก้ไขออเดอร์ (${carrier.expressName}) สำเร็จ`
                        : `เพิ่มออเดอร์ ${carrier.expressName} เข้า Catcher สำเร็จ`,
                )
                setEditingOrderId(null)
                setFreightList([])
                if (!keepReceiver) {
                    setReceiver(EMPTY_RECEIVER)
                }
                if (!keepParcelBasics) {
                    setParcelCategory(2)
                    setWidth('')
                    setLength('')
                    setHeight('')
                }
                setWeight('')
                setCodAmount('')
                setParcelDesc('')
                setHasInsurance(false)
                setParcelPrice('')
                setIsSpeed(false)
                setAcceptSpeedTerms(false)
                setCodItemCustomized(false)
                await loadCatcherData(activeCatcherId)
            } else {
                showToast('error', saveRes.msg || 'ไม่สามารถบันทึกออเดอร์เข้า Catcher ได้')
            }
        } catch {
            showToast('error', 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้')
        } finally {
            setAddingExpressCode(null)
        }
    }

    const handleDeleteOrder = async (orderId: string) => {
        try {
            const res = (await fetch('/api/mysave/cashcounter/delete-order', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ deleteOrderId: [orderId], cancelReason: '' }),
            }).then((r) => r.json())) as DeleteCounterOrderResult
            if (res.code === 200 && res.data) {
                showToast('success', 'ลบรายการพัสดุเรียบร้อยแล้ว')
                if (editingOrderId === orderId) setEditingOrderId(null)
                await loadCatcherData(activeCatcherId)
            } else {
                showToast('error', res.msg || 'ไม่สามารถลบรายการพัสดุได้')
            }
        } catch {
            showToast('error', 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้')
        }
    }

    const requestDeleteOrder = (order: CashCounterOrderItem) => {
        const orderId = order.counterOrderId || order.id
        setConfirmModal({
            title: 'ยืนยันลบพัสดุ',
            description: `ต้องการลบพัสดุของ "${order.recUserName || '-'}" ออกจาก Catcher ใช่หรือไม่?`,
            confirmLabel: 'ยืนยันลบ',
            tone: 'danger',
            onConfirm: () => handleDeleteOrder(orderId),
        })
    }

    const handleEditOrder = (order: CashCounterOrderItem) => {
        setEditingOrderId(order.counterOrderId || order.id)
        setReceiver({
            mobile: sanitizePhone(order.recUserMobile),
            name: order.recUserName,
            address: order.recAddress,
            district: order.recDistrict,
            city: order.recCity,
            province: order.recProvince,
            postCode: order.recPostCode,
            areaCode: order.recAreaCode,
        })
        setParcelCategory(order.packageCategory ?? 2)
        setWidth(String(order.width || ''))
        setLength(String(order.length || ''))
        setHeight(String(order.height || ''))
        setWeight(String(order.weight || ''))
        setCodAmount(order.codAmount > 0 ? String(order.codAmount) : '')
        setParcelDesc(order.parcelDesc || '')
        setHasInsurance(order.insuranceAmount > 0)
        setParcelPrice(order.insuranceAmount > 0 ? String(order.insuranceAmount) : '')
        setIsSpeed(Boolean(order.isSpeed))
        setAcceptSpeedTerms(Boolean(order.isSpeed))
        setConfirmCondition(true)
        if (order.parcelItems && order.parcelItems.length > 0) {
            setCodItem(order.parcelItems[0])
            setCodItemCustomized(true)
        }
        setFreightList([])
        window.scrollTo({ top: 0, behavior: 'smooth' })
        showToast('success', 'โหลดข้อมูลออเดอร์เพื่อแก้ไขแล้ว กรุณาคำนวณราคาและดับเบิ้ลคลิกเพื่อบันทึกทับ')
    }

    const requestCheckout = (orderIds?: string[], isNeedSplit = 1) => {
        const allIds = catcherOrders.map((o) => o.counterOrderId || o.id)
        const unpaidIds = catcherOrders.filter((o) => o.payStatus !== 2).map((o) => o.counterOrderId || o.id)
        const targetIds = orderIds ?? (unpaidIds.length > 0 ? unpaidIds : allIds)
        if (targetIds.length === 0) {
            showToast('error', 'ไม่มีรายการพัสดุในบิล')
            return
        }
        setConfirmModal({
            title: 'ยืนยันการชำระเงิน',
            description: `ต้องการชำระเงินและสร้างออเดอร์จำนวน ${targetIds.length} รายการ ใช่หรือไม่?`,
            confirmLabel: 'ยืนยันชำระเงิน',
            tone: 'primary',
            onConfirm: () => handleCheckout(targetIds, isNeedSplit),
        })
    }

    const handleCheckout = async (orderIds?: string[], isNeedSplit = 1) => {
        const allIds = catcherOrders.map((o) => o.counterOrderId || o.id)
        const unpaidIds = catcherOrders.filter((o) => o.payStatus !== 2).map((o) => o.counterOrderId || o.id)
        const targetIds = orderIds ?? (unpaidIds.length > 0 ? unpaidIds : allIds)
        if (targetIds.length === 0) {
            showToast('error', 'ไม่มีรายการพัสดุในบิล')
            return
        }
        setCheckingOut(true)
        try {
            const res = (await fetch('/api/mysave/cashcounter/checkout', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    cashCounterId: activeCatcherId,
                    counterOrderIdList: targetIds,
                    isNeedSplit,
                    senderMobile: sender.mobile,
                    senderName: sender.name,
                    senderPct: `${sender.district}-${sender.city}-${sender.province}-${sender.postCode}`,
                    senderPostCode: sender.postCode,
                    senderCertType: 1,
                    senderAddress: sender.address,
                    senderDistrict: sender.district,
                    senderCity: sender.city,
                    senderProvince: sender.province,
                    senderAreaCode: sender.areaCode,
                    senderTaxNum: sender.idCardNum ?? '',
                }),
            }).then((r) => r.json())) as CheckoutCounterResult

            if (res.code === 200 && res.data?.result) {
                showToast('success', 'ชำระเงินและสร้างออเดอร์สำเร็จ!')
                await Promise.all([loadCatcherData(activeCatcherId, catcherSearch), infoStore.fetch()])
            } else {
                const firstErr = res.data?.orderList?.find((o) => o.errorMsg)?.errorMsg
                showToast('error', firstErr || res.msg || 'ไม่สามารถชำระเงินได้')
            }
        } catch {
            showToast('error', 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์เพื่อชำระเงินได้')
        } finally {
            setCheckingOut(false)
        }
    }

    const handlePrintLabelByPno = async (pno: string) => {
        if (!pno) return
        setPrintingAction(`label-${pno}`)
        try {
            const res = (await fetch('/api/mysave/cashcounter/print-label-by-pno', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ pnos: [pno] }),
            }).then((r) => r.json())) as PrintUrlResult
            if (res.code === 200 && res.data?.url) {
                const targetOrder = catcherOrders.find((o) => o.expressPkgNum === pno)
                const shouldAutoPrint = !targetOrder || targetOrder.printStatus !== 1
                window.open(withAutoPrint(res.data.url, shouldAutoPrint), '_blank', 'noopener,noreferrer')
                setCatcherOrders((prev) =>
                    prev.map((o) => (o.expressPkgNum === pno ? { ...o, printStatus: 1 } : o)),
                )
                void loadCatcherData(activeCatcherId, catcherSearch)
            } else {
                showToast('error', res.msg || 'ไม่สามารถพิมพ์ใบปะหน้าได้')
            }
        } catch {
            showToast('error', 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้')
        } finally {
            setPrintingAction(null)
        }
    }

    const handlePrintAllLabelsCatcher = async () => {
        setPrintingAction('all-labels')
        try {
            const res = (await fetch('/api/mysave/cashcounter/print-waybill', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ cashCounterId: activeCatcherId, counterOrderIdList: [] }),
            }).then((r) => r.json())) as PrintUrlResult
            if (res.code === 200 && res.data?.url) {
                const hasUnprinted = catcherOrders.some((o) => o.payStatus === 2 && o.printStatus !== 1)
                window.open(withAutoPrint(res.data.url, hasUnprinted), '_blank', 'noopener,noreferrer')
                setCatcherOrders((prev) =>
                    prev.map((o) => (o.payStatus === 2 ? { ...o, printStatus: 1 } : o)),
                )
                void loadCatcherData(activeCatcherId, catcherSearch)
            } else {
                showToast('error', res.msg || 'ไม่สามารถพิมพ์ใบปะหน้ารวมได้')
            }
        } catch {
            showToast('error', 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้')
        } finally {
            setPrintingAction(null)
        }
    }

    const handlePrintReceiptCatcher = async () => {
        setPrintingAction('receipt')
        try {
            const paidIds = catcherOrders.filter((o) => o.payStatus === 2).map((o) => o.counterOrderId || o.id)
            const res = (await fetch('/api/mysave/print-receipt', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    cashCounterId: activeCatcherId,
                    counterOrderIdList: paidIds,
                }),
            }).then((r) => r.json())) as PrintUrlResult
            if (res.code === 200 && res.data?.url) {
                window.open(res.data.url, '_blank', 'noopener,noreferrer')
            } else {
                showToast('error', res.msg || 'ไม่สามารถพิมพ์ใบเสร็จได้')
            }
        } catch {
            showToast('error', 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้')
        } finally {
            setPrintingAction(null)
        }
    }

    const isCatcherPaid = catcherPayStatus === 2
    const allOrderIds = catcherOrders.map((o) => o.counterOrderId || o.id)
    const unpaidOrderIds = catcherOrders
        .filter((o) => o.payStatus !== 2)
        .map((o) => o.counterOrderId || o.id)
    const checkoutOrderIds = unpaidOrderIds.length > 0 ? unpaidOrderIds : allOrderIds
    const totalPriceDisplay =
        counterPrice?.userTotalFee ?? catcherOrders.reduce((sum, o) => sum + Number(o.userPayFee || 0), 0)

    return (
        <div className="mx-auto max-w-7xl select-none space-y-5">
            {/* Toast */}
            {toast && (
                <div
                    className={`fixed right-5 bottom-5 z-50 rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-lg ${toast.type === 'success' ? 'bg-[#168579]' : 'bg-rose-600'
                        }`}
                >
                    {toast.text}
                </div>
            )}

            {isCatcherLocked && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
                    Catcher นี้ชำระเงิน (Checkout) เรียบร้อยแล้ว ไม่สามารถเพิ่มหรือแก้ไขพัสดุได้ — กด{' '}
                    <span className="font-bold">เครื่องหมายบวก (+)</span> ด้านล่างเพื่อเปิดบิล Catcher ใหม่
                </div>
            )}

            {/* Left: STEP 1, 2, 3 | Right: STEP 4 */}
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:items-stretch">
                <div className="flex flex-col gap-3">
                    {/* STEP 1: Sender */}
                    <section className="rounded-2xl border border-[#DCE9E7] bg-white p-3.5 shadow-xs">
                        <div className="mb-2.5 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#168579] text-xs font-bold text-white">
                                    1
                                </span>
                                <h2 className="text-sm font-bold text-slate-900">STEP 1 ผู้ส่ง</h2>
                                <span className="hidden text-[11px] text-slate-400 sm:inline">
                                    • เก็บข้อมูลจนกว่าจะเปิดบิลใหม่
                                </span>
                            </div>
                            {catcherSenderSaved && (
                                <span className="rounded-md bg-[#E5F3F0] px-2 py-0.5 text-[11px] font-semibold text-[#168579]">
                                    บันทึกใน Catcher แล้ว
                                </span>
                            )}
                        </div>

                        <div className="space-y-2">
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[auto_1fr]">
                                <div ref={senderBoxRef} className="relative flex items-center gap-2">
                                    <label className="w-20 shrink-0 text-xs font-semibold text-slate-700">
                                        <span className="text-rose-500">*</span> เบอร์มือถือ
                                    </label>
                                    <input
                                        type="tel"
                                        disabled={isCatcherLocked}
                                        value={sender.mobile}
                                        onFocus={() => setSenderDropdownOpen(true)}
                                        onChange={(e) => {
                                            setSender((p) => ({ ...p, mobile: sanitizePhone(e.target.value) }))
                                            setSenderDropdownOpen(true)
                                        }}
                                        placeholder="0812345678"
                                        className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm tabular-nums outline-none focus:border-[#168579] disabled:bg-slate-100 sm:w-29 sm:flex-none"
                                    />
                                    {senderDropdownOpen &&
                                        !isCatcherLocked &&
                                        sender.mobile.trim().length > 6 &&
                                        (senderSearching || senderAddresses.length > 0) && (
                                            <div className="absolute top-full left-0 z-30 mt-1 max-h-56 w-full min-w-72 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg sm:w-80">
                                                {senderSearching ? (
                                                    <div className="px-3 py-2.5 text-xs text-slate-500">กำลังค้นหา...</div>
                                                ) : (
                                                    senderAddresses.map((rec) => (
                                                        <button
                                                            key={rec.id}
                                                            type="button"
                                                            onClick={() => selectSenderRecord(rec)}
                                                            className="block w-full border-b border-slate-50 px-3 py-2 text-left text-xs hover:bg-[#F4F8F7] last:border-b-0"
                                                        >
                                                            <div className="font-bold text-slate-800">
                                                                {rec.name}{' '}
                                                                <span className="tabular-nums text-[#168579]">
                                                                    ({rec.mobile})
                                                                </span>
                                                            </div>
                                                            <div className="truncate text-slate-500">
                                                                {rec.adress} ต.{rec.district} อ.{rec.city} จ.{rec.province}{' '}
                                                                {rec.postcode}
                                                            </div>
                                                        </button>
                                                    ))
                                                )}
                                            </div>
                                        )}
                                </div>

                                <div className="flex items-center gap-2 sm:gap-0">
                                    <label className="w-20 shrink-0 text-xs font-semibold text-slate-700 sm:w-16">
                                        <span className="text-rose-500">*</span> ชื่อ-สกุล
                                    </label>
                                    <input
                                        type="text"
                                        disabled={isCatcherLocked}
                                        value={sender.name}
                                        onChange={(e) => setSender((p) => ({ ...p, name: e.target.value }))}
                                        placeholder="ชื่อ-สกุล ผู้ส่ง"
                                        className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm outline-none focus:border-[#168579] disabled:bg-slate-100"
                                    />
                                </div>
                            </div>

                            <div className="flex items-center gap-2">
                                <label className="w-20 shrink-0 text-xs font-semibold text-slate-700">
                                    <span className="text-rose-500">*</span> พื้นที่บริการ
                                </label>
                                <div className="min-w-0 flex-1">
                                    <RegionAutocomplete
                                        disabled={isCatcherLocked}
                                        valueLabel={formatRegionLabel(sender)}
                                        onSelect={(r) =>
                                            setSender((p) => ({
                                                ...p,
                                                district: r.district,
                                                city: r.city,
                                                province: r.province,
                                                postCode: r.zipCode,
                                                areaCode: r.originCode || r.destinationCode || 'NE',
                                            }))
                                        }
                                    />
                                </div>
                            </div>

                            <div className="flex items-center gap-2">
                                <label className="w-20 shrink-0 text-xs font-semibold text-slate-700">
                                    <span className="text-rose-500">*</span> ที่อยู่
                                </label>
                                <input
                                    type="text"
                                    disabled={isCatcherLocked}
                                    value={sender.address}
                                    onChange={(e) => setSender((p) => ({ ...p, address: e.target.value }))}
                                    placeholder="บ้านเลขที่ หมู่ ซอย ถนน"
                                    className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm outline-none focus:border-[#168579] disabled:bg-slate-100"
                                />
                            </div>

                            <div className="flex items-center gap-2">
                                <label className="w-20 shrink-0 text-xs font-semibold text-slate-700">
                                    <span className="text-rose-500">*</span> บัตรประชาชน
                                </label>
                                <input
                                    type="text"
                                    disabled={isCatcherLocked}
                                    value={sender.idCardNum ?? ''}
                                    onChange={(e) => setSender((p) => ({ ...p, idCardNum: e.target.value }))}
                                    placeholder="เลขบัตรประชาชน 13 หลัก"
                                    className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm tabular-nums outline-none focus:border-[#168579] disabled:bg-slate-100"
                                />
                            </div>
                        </div>
                    </section>

                    {/* STEP 2: Receiver */}
                    <section className="rounded-2xl border border-[#DCE9E7] bg-white p-3.5 shadow-xs">
                        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#168579] text-xs font-bold text-white">
                                    2
                                </span>
                                <h2 className="text-sm font-bold text-slate-900">STEP 2 ผู้รับ</h2>
                            </div>

                            <div className="flex items-center gap-2">
                                <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50">
                                    <input
                                        type="checkbox"
                                        checked={keepReceiver}
                                        onChange={(e) => setKeepReceiver(e.target.checked)}
                                        className="accent-[#168579]"
                                    />
                                    ผู้รับคนเดียวกัน
                                </label>
                                <button
                                    type="button"
                                    disabled={isCatcherLocked}
                                    onClick={() => setReceiver(EMPTY_RECEIVER)}
                                    className="rounded-lg border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                                >
                                    ล้างข้อมูลผู้รับ
                                </button>
                            </div>
                        </div>

                        <div className="space-y-2">
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[auto_1fr]">
                                <div ref={recBoxRef} className="relative flex items-center gap-2">
                                    <label className="w-20 shrink-0 text-xs font-semibold text-slate-700">
                                        <span className="text-rose-500">*</span> เบอร์มือถือ
                                    </label>
                                    <input
                                        type="tel"
                                        disabled={isCatcherLocked}
                                        value={receiver.mobile}
                                        onFocus={() => setRecDropdownOpen(true)}
                                        onChange={(e) => {
                                            setReceiver((p) => ({ ...p, mobile: sanitizePhone(e.target.value) }))
                                            setRecDropdownOpen(true)
                                        }}
                                        placeholder="0812345678"
                                        className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm tabular-nums outline-none focus:border-[#168579] disabled:bg-slate-100 sm:w-29 sm:flex-none"
                                    />
                                    {recDropdownOpen &&
                                        !isCatcherLocked &&
                                        receiver.mobile.trim().length > 6 &&
                                        (recSearching || recAddresses.length > 0) && (
                                            <div className="absolute top-full left-0 z-30 mt-1 max-h-56 w-full min-w-72 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg sm:w-80">
                                                {recSearching ? (
                                                    <div className="px-3 py-2.5 text-xs text-slate-500">กำลังค้นหา...</div>
                                                ) : (
                                                    recAddresses.map((rec) => (
                                                        <button
                                                            key={rec.id}
                                                            type="button"
                                                            onClick={() => selectReceiverRecord(rec)}
                                                            className="block w-full border-b border-slate-50 px-3 py-2 text-left text-xs hover:bg-[#F4F8F7] last:border-b-0"
                                                        >
                                                            <div className="font-bold text-slate-800">
                                                                {rec.name}{' '}
                                                                <span className="tabular-nums text-[#168579]">
                                                                    ({rec.mobile})
                                                                </span>
                                                            </div>
                                                            <div className="truncate text-slate-500">
                                                                {rec.adress} ต.{rec.district} อ.{rec.city} จ.{rec.province}{' '}
                                                                {rec.postcode}
                                                            </div>
                                                        </button>
                                                    ))
                                                )}
                                            </div>
                                        )}
                                </div>

                                <div className="flex items-center gap-2 sm:gap-0">
                                    <label className="w-20 shrink-0 text-xs font-semibold text-slate-700 sm:w-16">
                                        <span className="text-rose-500">*</span> ชื่อ-สกุล
                                    </label>
                                    <input
                                        type="text"
                                        disabled={isCatcherLocked}
                                        value={receiver.name}
                                        onChange={(e) => setReceiver((p) => ({ ...p, name: e.target.value }))}
                                        placeholder="ชื่อ-สกุล ผู้รับ"
                                        className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm outline-none focus:border-[#168579] disabled:bg-slate-100"
                                    />
                                </div>
                            </div>

                            <div className="flex items-center gap-2">
                                <label className="w-20 shrink-0 text-xs font-semibold text-slate-700">
                                    <span className="text-rose-500">*</span> พื้นที่บริการ
                                </label>
                                <div className="min-w-0 flex-1">
                                    <RegionAutocomplete
                                        disabled={isCatcherLocked}
                                        valueLabel={formatRegionLabel(receiver)}
                                        onSelect={(r) =>
                                            setReceiver((p) => ({
                                                ...p,
                                                district: r.district,
                                                city: r.city,
                                                province: r.province,
                                                postCode: r.zipCode,
                                                areaCode: r.destinationCode || r.originCode || 'B',
                                            }))
                                        }
                                    />
                                </div>
                            </div>

                            <div className="flex items-center gap-2">
                                <label className="w-20 shrink-0 text-xs font-semibold text-slate-700">
                                    <span className="text-rose-500">*</span> ที่อยู่
                                </label>
                                <input
                                    type="text"
                                    disabled={isCatcherLocked}
                                    value={receiver.address}
                                    onChange={(e) => setReceiver((p) => ({ ...p, address: e.target.value }))}
                                    placeholder="บ้านเลขที่ หมู่ ซอย ถนน"
                                    className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm outline-none focus:border-[#168579] disabled:bg-slate-100"
                                />
                            </div>
                        </div>
                    </section>

                    {/* STEP 3: Parcel */}
                    <section className="rounded-2xl border border-[#DCE9E7] bg-white p-3.5 shadow-xs">
                        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#168579] text-xs font-bold text-white">
                                    3
                                </span>
                                <h2 className="text-sm font-bold text-slate-900">STEP 3 พัสดุ</h2>
                                {editingOrderId && (
                                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800">
                                        แก้ไข #{editingOrderId}
                                    </span>
                                )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                {editingOrderId && (
                                    <button
                                        type="button"
                                        onClick={() => setEditingOrderId(null)}
                                        className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                                    >
                                        ยกเลิกแก้ไข
                                    </button>
                                )}
                                <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50">
                                    <input
                                        type="checkbox"
                                        checked={keepParcelBasics}
                                        onChange={(e) => setKeepParcelBasics(e.target.checked)}
                                        className="accent-[#168579]"
                                    />
                                    จดจำ (ประเภท &amp; ขนาด)
                                </label>
                                <button
                                    type="button"
                                    disabled={isCatcherLocked}
                                    onClick={() => {
                                        setParcelCategory(2)
                                        setWidth('')
                                        setLength('')
                                        setHeight('')
                                        setWeight('')
                                        setCodAmount('')
                                        setParcelDesc('')
                                        setHasInsurance(false)
                                        setParcelPrice('')
                                        setIsSpeed(false)
                                        setAcceptSpeedTerms(false)
                                        setCodItemCustomized(false)
                                    }}
                                    className="rounded-lg border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                                >
                                    ล้างข้อมูลพัสดุ
                                </button>
                            </div>
                        </div>

                        <div className="space-y-2">
                            {/* Row 1: ประเภทสินค้า + กล่องด่วน */}
                            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                                <div className="flex items-center gap-2 sm:contents">
                                    <label className="w-20 shrink-0 text-xs font-semibold text-slate-700">
                                        <span className="text-rose-500">*</span> ประเภทสินค้า
                                    </label>
                                    <div className="relative min-w-0 flex-1 sm:min-w-36 sm:max-w-44">
                                        <select
                                            disabled={isCatcherLocked}
                                            value={parcelCategory}
                                            onChange={(e) => setParcelCategory(Number(e.target.value))}
                                            className="w-full appearance-none rounded-lg border border-slate-200 bg-white py-1.5 pr-8 pl-2.5 text-sm outline-none focus:border-[#168579] disabled:bg-slate-100"
                                        >
                                            {categoryOptions.map((c) => (
                                                <option key={c.code} value={c.code}>
                                                    {c.name}
                                                </option>
                                            ))}
                                        </select>
                                        <svg
                                            viewBox="0 0 20 20"
                                            fill="currentColor"
                                            className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-slate-400"
                                            aria-hidden="true"
                                        >
                                            <path
                                                fillRule="evenodd"
                                                d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.168l3.71-3.938a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z"
                                                clipRule="evenodd"
                                            />
                                        </svg>
                                    </div>
                                </div>

                                {boxSizes.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-1 pl-22 sm:pl-0">
                                        {boxSizes.slice(0, 4).map((box) => {
                                            const parts = (box.actualSize || box.exhibitionSize || '')
                                                .split('*')
                                                .map((v) => Number(v.trim()))
                                            const valid =
                                                parts.length === 3 && parts.every((n) => Number.isFinite(n) && n > 0)
                                            if (!valid) return null
                                            const isSelected =
                                                width === String(parts[0]) &&
                                                length === String(parts[1]) &&
                                                height === String(parts[2])
                                            return (
                                                <button
                                                    key={box.id}
                                                    type="button"
                                                    disabled={isCatcherLocked}
                                                    onClick={() => {
                                                        setWidth(String(parts[0]))
                                                        setLength(String(parts[1]))
                                                        setHeight(String(parts[2]))
                                                    }}
                                                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition disabled:opacity-50 ${isSelected
                                                        ? 'border-[#168579] bg-[#168579] text-white'
                                                        : 'border-[#DCE9E7] bg-[#F4F8F7] text-[#168579] hover:border-[#168579]/50 hover:bg-[#E5F3F0]'
                                                        }`}
                                                    title={`${box.sizeDescribe} (${box.exhibitionSize} ซม.)`}
                                                >
                                                    <svg
                                                        viewBox="0 0 24 24"
                                                        fill="none"
                                                        stroke="currentColor"
                                                        strokeWidth="1.8"
                                                        className="size-3.5 shrink-0"
                                                        aria-hidden="true"
                                                    >
                                                        <path
                                                            strokeLinecap="round"
                                                            strokeLinejoin="round"
                                                            d="m21 7.5-9-5.25L3 7.5m18 0-9 5.25m9-5.25v9l-9 5.25M3 7.5l9 5.25M3 7.5v9l9 5.25m0-9v9"
                                                        />
                                                    </svg>
                                                    <span>{box.sizeDescribe || box.exhibitionSize}</span>
                                                </button>
                                            )
                                        })}
                                    </div>
                                )}
                            </div>

                            {/* Row 2: น้ำหนัก(kg) + ขนาด(cm) กว้าง x ยาว x สูง + ปุ่มเลือกกล่อง */}
                            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                                <div className="flex items-center gap-2 sm:contents">
                                    <label className="w-20 shrink-0 text-xs font-semibold text-slate-700">
                                        <span className="text-rose-500">*</span> น้ำหนัก(kg)
                                    </label>
                                    <input
                                        type="number"
                                        min="0.001"
                                        step="0.001"
                                        disabled={isCatcherLocked}
                                        value={weight}
                                        onChange={(e) => setWeight(e.target.value)}
                                        placeholder="0.225"
                                        className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm tabular-nums outline-none focus:border-[#168579] disabled:bg-slate-100 sm:w-22 sm:flex-none"
                                    />
                                </div>

                                <div className="flex items-center gap-2 sm:contents">
                                    <label className="w-20 shrink-0 text-xs font-semibold text-slate-700 sm:ml-1 sm:w-auto">
                                        <span className="text-rose-500">*</span> ขนาด(cm)
                                    </label>
                                    <div className="flex min-w-0 flex-1 items-center gap-1 sm:flex-none">
                                        <input
                                            type="number"
                                            min={1}
                                            max={999}
                                            step="any"
                                            disabled={isCatcherLocked}
                                            value={width}
                                            onChange={(e) => setWidth(e.target.value)}
                                            placeholder="กว้าง"
                                            className="input-number-no-spinner min-w-0 flex-1 rounded-lg border border-slate-200 px-1.5 py-1.5 text-center text-sm tabular-nums outline-none focus:border-[#168579] disabled:bg-slate-100 sm:w-13 sm:flex-none"
                                        />
                                        <span className="text-xs font-bold text-slate-400">×</span>
                                        <input
                                            type="number"
                                            min={1}
                                            max={999}
                                            step="any"
                                            disabled={isCatcherLocked}
                                            value={length}
                                            onChange={(e) => setLength(e.target.value)}
                                            placeholder="ยาว"
                                            className="input-number-no-spinner min-w-0 flex-1 rounded-lg border border-slate-200 px-1.5 py-1.5 text-center text-sm tabular-nums outline-none focus:border-[#168579] disabled:bg-slate-100 sm:w-13 sm:flex-none"
                                        />
                                        <span className="text-xs font-bold text-slate-400">×</span>
                                        <input
                                            type="number"
                                            min={1}
                                            max={999}
                                            step="any"
                                            disabled={isCatcherLocked}
                                            value={height}
                                            onChange={(e) => setHeight(e.target.value)}
                                            placeholder="สูง"
                                            className="input-number-no-spinner min-w-0 flex-1 rounded-lg border border-slate-200 px-1.5 py-1.5 text-center text-sm tabular-nums outline-none focus:border-[#168579] disabled:bg-slate-100 sm:w-13 sm:flex-none"
                                        />
                                        <button
                                            type="button"
                                            disabled={isCatcherLocked}
                                            onClick={() => setBoxModalOpen(true)}
                                            title="เลือกขนาดกล่อง"
                                            aria-label="เลือกขนาดกล่อง"
                                            className="ml-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-[#168579]/30 bg-[#E5F3F0] text-[#168579] transition hover:bg-[#168579] hover:text-white disabled:opacity-50"
                                        >
                                            <svg
                                                viewBox="0 0 20 20"
                                                fill="currentColor"
                                                className="size-4"
                                                aria-hidden="true"
                                            >
                                                <path d="M10.75 4.75a.75.75 0 0 0-1.5 0v4.5h-4.5a.75.75 0 0 0 0 1.5h4.5v4.5a.75.75 0 0 0 1.5 0v-4.5h4.5a.75.75 0 0 0 0-1.5h-4.5v-4.5Z" />
                                            </svg>
                                        </button>
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                <div className="flex items-center gap-2">
                                    <label className="w-20 shrink-0 text-xs font-semibold text-slate-700">ยอด COD</label>
                                    <div className="flex min-w-0 flex-1 items-center gap-1.5">
                                        <input
                                            type="number"
                                            min={0}
                                            step="any"
                                            disabled={isCatcherLocked}
                                            value={codAmount}
                                            onChange={(e) => setCodAmount(e.target.value)}
                                            placeholder="0 (บาท)"
                                            className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm tabular-nums outline-none focus:border-[#168579] disabled:bg-slate-100"
                                        />
                                        {Number(codAmount || 0) > 0 && (
                                            <button
                                                type="button"
                                                disabled={isCatcherLocked}
                                                onClick={() => setCodModalOpen(true)}
                                                className={`shrink-0 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-white transition ${codItemCustomized
                                                    ? 'bg-[#168579] hover:bg-[#126E65]'
                                                    : 'bg-amber-600 hover:bg-amber-700'
                                                    }`}
                                            >
                                                สินค้า*
                                            </button>
                                        )}
                                    </div>
                                </div>

                                <div className="flex items-center gap-2 sm:gap-0">
                                    <label className="w-20 shrink-0 text-xs font-semibold text-slate-700 sm:w-16">
                                        หมายเหตุ
                                    </label>
                                    <input
                                        type="text"
                                        disabled={isCatcherLocked}
                                        value={parcelDesc}
                                        onChange={(e) => setParcelDesc(e.target.value)}
                                        placeholder="หมายเหตุ (ถ้ามี)"
                                        className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm outline-none focus:border-[#168579] disabled:bg-slate-100"
                                    />
                                </div>
                            </div>

                            <div className="flex items-center gap-2">
                                <span className="w-20 shrink-0 text-xs font-semibold text-slate-700">ประกันพัสดุ</span>
                                <div className="flex min-w-0 flex-1 items-center gap-2">
                                    <label className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
                                        <input
                                            type="checkbox"
                                            disabled={isCatcherLocked}
                                            checked={hasInsurance}
                                            onChange={(e) => {
                                                setHasInsurance(e.target.checked)
                                                if (!e.target.checked) setParcelPrice('')
                                            }}
                                            className="accent-[#168579]"
                                        />
                                        <span>คุ้มครองเพิ่ม</span>
                                    </label>
                                    {hasInsurance && (
                                        <input
                                            type="number"
                                            min={1}
                                            disabled={isCatcherLocked}
                                            value={parcelPrice}
                                            onChange={(e) => setParcelPrice(e.target.value)}
                                            placeholder="มูลค่าสินค้า (บาท)"
                                            className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm tabular-nums outline-none focus:border-[#168579] disabled:bg-slate-100"
                                        />
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Required checkboxes */}
                        <div className="mt-2.5 flex flex-col gap-1.5 rounded-xl border border-slate-100 bg-[#F4F8F7] px-3 py-2 text-xs">
                            <label className="flex cursor-pointer items-center gap-2">
                                <input
                                    type="checkbox"
                                    disabled={isCatcherLocked}
                                    checked={confirmCondition}
                                    onChange={(e) => setConfirmCondition(e.target.checked)}
                                    className="accent-[#168579]"
                                />
                                <span className="text-slate-800">
                                    ยืนยันพัสดุมีสภาพสมบูรณ์{' '}
                                    <a
                                        href="https://www3.mysave.co/insurance-policy"
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="font-semibold text-[#168579] underline"
                                    >
                                        เงื่อนไขและข้อกำหนดคุ้มครองพัสดุ
                                    </a>{' '}
                                    <span className="text-rose-500">*</span>
                                </span>
                            </label>

                            <div className="flex flex-wrap items-center gap-4">
                                <label className="flex cursor-pointer items-center gap-2">
                                    <input
                                        type="checkbox"
                                        disabled={isCatcherLocked}
                                        checked={isSpeed}
                                        onChange={(e) => {
                                            setIsSpeed(e.target.checked)
                                            if (!e.target.checked) setAcceptSpeedTerms(false)
                                        }}
                                        className="accent-[#168579]"
                                    />
                                    <span className="font-medium text-slate-800">บริการ SPEED (ส่งด่วน)</span>
                                </label>

                                {isSpeed && (
                                    <label className="flex cursor-pointer items-center gap-2">
                                        <input
                                            type="checkbox"
                                            disabled={isCatcherLocked}
                                            checked={acceptSpeedTerms}
                                            onChange={(e) => setAcceptSpeedTerms(e.target.checked)}
                                            className="accent-[#168579]"
                                        />
                                        <span className="text-slate-800">
                                            ยอมรับเงื่อนไข{' '}
                                            <a
                                                href="https://www3.mysave.co/speed-policy"
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="font-semibold text-[#168579] underline"
                                            >
                                                บริการ Speed
                                            </a>{' '}
                                            <span className="text-rose-500">*</span>
                                        </span>
                                    </label>
                                )}
                            </div>
                        </div>
                    </section>
                </div>

                {/* STEP 4: Calculate Price (Right Column) */}
                <section className="flex flex-col rounded-2xl border border-[#DCE9E7] bg-white p-3.5 shadow-xs lg:h-0 lg:min-h-full">
                    <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#168579] text-xs font-bold text-white">
                                4
                            </span>
                            <h2 className="truncate text-sm font-bold text-slate-900">STEP 4 คำนวณราคา</h2>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                            <div ref={colDropdownRef} className="relative">
                                <button
                                    type="button"
                                    onClick={() => {
                                        if (!colDropdownOpen && colDropdownRef.current) {
                                            const rect = colDropdownRef.current.getBoundingClientRect()
                                            const spaceBelow = window.innerHeight - rect.bottom
                                            const spaceAbove = rect.top
                                            setColDropUp(spaceBelow < 280 && spaceAbove > spaceBelow)
                                        }
                                        setColDropdownOpen((prev) => !prev)
                                    }}
                                    className="inline-flex items-center gap-1 rounded-lg border border-[#DCE9E7] bg-white px-2 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-[#F4F8F7] sm:px-2.5"
                                >
                                    <span>แสดงคอลัมน์</span>
                                    <svg
                                        viewBox="0 0 20 20"
                                        fill="currentColor"
                                        className={`size-3.5 text-slate-400 transition ${colDropdownOpen ? 'rotate-180' : ''}`}
                                        aria-hidden="true"
                                    >
                                        <path
                                            fillRule="evenodd"
                                            d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.168l3.71-3.938a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z"
                                            clipRule="evenodd"
                                        />
                                    </svg>
                                </button>

                                {colDropdownOpen && (
                                    <div
                                        className={`absolute right-0 z-30 w-48 rounded-xl border border-slate-200 bg-white p-2 shadow-lg ${
                                            colDropUp ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
                                        }`}
                                    >
                                        <div className="mb-1.5 px-2 text-[11px] font-bold text-slate-400">
                                            เลือกคอลัมน์ที่แสดง
                                        </div>
                                        <div className="space-y-0.5">
                                            {(
                                                [
                                                    ['carrier', 'บริษัทขนส่ง'],
                                                    ['shopPrice', 'ราคาขาย'],
                                                    ['price', 'ค่าขนส่ง'],
                                                    ['profit', 'รายได้'],
                                                    ['duration', 'ระยะเวลา'],
                                                    ['cost', 'ต้นทุน'],
                                                    ['terms', 'เงื่อนไข'],
                                                ] as const
                                            ).map(([key, label]) => (
                                                <label
                                                    key={key}
                                                    className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-slate-700 hover:bg-[#F4F8F7]"
                                                >
                                                    <input
                                                        type="checkbox"
                                                        checked={visibleCols[key]}
                                                        onChange={(e) =>
                                                            setVisibleCols((prev) => ({
                                                                ...prev,
                                                                [key]: e.target.checked,
                                                            }))
                                                        }
                                                        className="accent-[#168579]"
                                                    />
                                                    <span>{label}</span>
                                                </label>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>

                            <button
                                type="button"
                                disabled={calculating || isCatcherLocked}
                                onClick={() => void handleCalculatePrice()}
                                className="whitespace-nowrap rounded-lg bg-[#168579] px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#126E65] disabled:opacity-50 sm:px-3.5"
                            >
                                {calculating ? 'กำลังคำนวณราคา...' : 'คำนวณราคา'}
                            </button>
                        </div>
                    </div>

                    <div className="flex min-h-0 flex-1 flex-col">
                        {activeFreightList.length === 0 ? (
                            <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-400 sm:p-8">
                                กรอกข้อมูล STEP 1-3 แล้วกดปุ่ม &ldquo;คำนวณราคา&rdquo; เพื่อเปรียบเทียบราคาขนส่ง
                            </div>
                        ) : (
                            <>
                                {/* Desktop Freight Table */}
                                <div className="hidden min-h-0 flex-1 overflow-auto rounded-xl border border-slate-200 sm:block">
                                    <table className="w-full min-w-160 text-left text-sm">
                                        <thead className="sticky top-0 z-10 bg-[#F4F8F7] text-xs font-semibold text-slate-600">
                                            <tr>
                                                {visibleCols.carrier && <th className="px-4 py-3">บริษัทขนส่ง</th>}
                                                {visibleCols.shopPrice && <th className="px-4 py-3 text-right">ราคาขาย</th>}
                                                {visibleCols.price && <th className="px-4 py-3 text-right">ค่าขนส่ง</th>}
                                                {visibleCols.cost && <th className="px-4 py-3 text-right">ต้นทุน</th>}
                                                {visibleCols.profit && <th className="px-4 py-3 text-right">รายได้</th>}
                                                {visibleCols.duration && <th className="px-4 py-3 text-center">ระยะเวลา</th>}
                                                {visibleCols.terms && <th className="px-4 py-3 text-center">เงื่อนไข</th>}
                                                <th className="px-4 py-3 text-right">เลือก</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {activeFreightList.map((f) => {
                                                const userTotal = calcUserTotal(f)
                                                const agentTotal = calcAgentTotal(f)
                                                const profit = userTotal - agentTotal
                                                const isAdding = addingExpressCode === f.expressCode
                                                return (
                                                    <tr
                                                        key={`${f.expressId}-${f.expressCode}`}
                                                        onDoubleClick={() => void handleAddOrderToCatcher(f)}
                                                        title={
                                                            f.canChoose
                                                                ? 'ดับเบิ้ลคลิกเพื่อเพิ่มเข้า Catcher'
                                                                : f.disableReason || 'ไม่สามารถเลือกขนส่งนี้ได้'
                                                        }
                                                        className={`transition ${f.canChoose
                                                            ? 'cursor-pointer hover:bg-[#F4F8F7]'
                                                            : 'cursor-not-allowed bg-slate-50 opacity-50'
                                                            }`}
                                                    >
                                                        {visibleCols.carrier && (
                                                            <td className="px-4 py-3">
                                                                <div className="flex items-center gap-3">
                                                                    {f.expressLogo && (
                                                                        <img
                                                                            src={f.expressLogo}
                                                                            alt={f.expressName}
                                                                            className="h-8 w-8 rounded-lg border border-slate-100 object-contain"
                                                                        />
                                                                    )}
                                                                    <div>
                                                                        <div className="font-bold text-slate-900">
                                                                            {f.expressName}
                                                                        </div>
                                                                        {!f.canChoose && f.disableReason && (
                                                                            <div className="text-xs text-rose-600">
                                                                                {f.disableReason}
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            </td>
                                                        )}
                                                        {visibleCols.shopPrice && (
                                                            <td className="px-4 py-3 text-right font-extrabold tabular-nums text-[#168579]">
                                                                {typeof f.shopPrice === 'number' && f.shopPrice > 0
                                                                    ? `฿${formatBalance(f.shopPrice)}`
                                                                    : '-'}
                                                            </td>
                                                        )}
                                                        {visibleCols.price && (
                                                            <td className="px-4 py-3 text-right font-bold tabular-nums text-slate-900">
                                                                ฿{formatBalance(userTotal)}
                                                            </td>
                                                        )}
                                                        {visibleCols.cost && (
                                                            <td className="px-4 py-3 text-right tabular-nums text-slate-600">
                                                                ฿{formatBalance(agentTotal)}
                                                            </td>
                                                        )}
                                                        {visibleCols.profit && (
                                                            <td className="px-4 py-3 text-right font-semibold tabular-nums text-emerald-700">
                                                                +฿{formatBalance(profit)}
                                                            </td>
                                                        )}
                                                        {visibleCols.duration && (
                                                            <td className="px-4 py-3 text-center text-xs tabular-nums text-slate-600">
                                                                {f.efficiency ? `~${Math.round(f.efficiency)} ชม.` : '-'}
                                                            </td>
                                                        )}
                                                        {visibleCols.terms && (
                                                            <td className="px-4 py-3 text-center">
                                                                {f.expressAgreement ? (
                                                                    <button
                                                                        type="button"
                                                                        onClick={(e) => {
                                                                            e.stopPropagation()
                                                                            setAgreementModal({
                                                                                title: f.expressName,
                                                                                html: f.expressAgreement || '',
                                                                            })
                                                                        }}
                                                                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-white"
                                                                    >
                                                                        ดูเงื่อนไข
                                                                    </button>
                                                                ) : (
                                                                    '-'
                                                                )}
                                                            </td>
                                                        )}
                                                        <td className="px-4 py-3 text-right">
                                                            <button
                                                                type="button"
                                                                disabled={!f.canChoose || isCatcherLocked || Boolean(addingExpressCode)}
                                                                onClick={(e) => {
                                                                    e.stopPropagation()
                                                                    void handleAddOrderToCatcher(f)
                                                                }}
                                                                className="rounded-lg bg-[#E5F3F0] px-3 py-1.5 text-xs font-semibold text-[#168579] hover:bg-[#168579] hover:text-white disabled:opacity-40"
                                                            >
                                                                {isAdding ? 'กำลังเพิ่ม...' : editingOrderId ? 'บันทึกแก้ไข' : '+ เพิ่ม'}
                                                            </button>
                                                        </td>
                                                    </tr>
                                                )
                                            })}
                                        </tbody>
                                    </table>
                                </div>

                                {/* Mobile Freight Cards */}
                                <div className="space-y-2.5 sm:hidden">
                                    {activeFreightList.map((f) => {
                                        const userTotal = calcUserTotal(f)
                                        const agentTotal = calcAgentTotal(f)
                                        const profit = userTotal - agentTotal
                                        const isAdding = addingExpressCode === f.expressCode
                                        return (
                                            <div
                                                key={`m-${f.expressId}-${f.expressCode}`}
                                                className={`rounded-xl border border-slate-200 p-3.5 ${f.canChoose ? 'bg-white' : 'bg-slate-50 opacity-60'
                                                    }`}
                                            >
                                                <div className="flex items-center justify-between gap-2">
                                                    <div className="flex min-w-0 items-center gap-2.5">
                                                        {f.expressLogo && (
                                                            <img
                                                                src={f.expressLogo}
                                                                alt={f.expressName}
                                                                className="h-8 w-8 shrink-0 rounded-lg border border-slate-100 object-contain"
                                                            />
                                                        )}
                                                        <div className="min-w-0">
                                                            <div className="truncate text-sm font-bold text-slate-900">
                                                                {f.expressName}
                                                            </div>
                                                            {visibleCols.duration && f.efficiency && (
                                                                <div className="text-[11px] tabular-nums text-slate-500">
                                                                    ~{Math.round(f.efficiency)} ชม.
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                    {(visibleCols.shopPrice || visibleCols.price) && (
                                                        <div className="text-right">
                                                            {visibleCols.shopPrice && typeof f.shopPrice === 'number' && f.shopPrice > 0 ? (
                                                                <div className="text-base font-extrabold tabular-nums text-[#168579]">
                                                                    ฿{formatBalance(f.shopPrice)}
                                                                </div>
                                                            ) : visibleCols.price ? (
                                                                <div className="text-base font-extrabold tabular-nums text-[#183C43]">
                                                                    ฿{formatBalance(userTotal)}
                                                                </div>
                                                            ) : null}
                                                            {visibleCols.shopPrice && visibleCols.price && typeof f.shopPrice === 'number' && f.shopPrice > 0 && (
                                                                <div className="text-[11px] tabular-nums text-slate-500">
                                                                    ขนส่ง ฿{formatBalance(userTotal)}
                                                                </div>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>

                                                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs">
                                                    <div className="flex flex-wrap items-center gap-3">
                                                        {visibleCols.cost && (
                                                            <span className="tabular-nums text-slate-500">
                                                                ต้นทุน ฿{formatBalance(agentTotal)}
                                                            </span>
                                                        )}
                                                        {visibleCols.profit && (
                                                            <span className="font-semibold tabular-nums text-emerald-700">
                                                                รายได้ +฿{formatBalance(profit)}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        {visibleCols.terms && f.expressAgreement && (
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    setAgreementModal({
                                                                        title: f.expressName,
                                                                        html: f.expressAgreement || '',
                                                                    })
                                                                }
                                                                className="rounded-lg border border-slate-200 px-2.5 py-1.5 font-medium text-slate-600"
                                                            >
                                                                เงื่อนไข
                                                            </button>
                                                        )}
                                                        <button
                                                            type="button"
                                                            disabled={!f.canChoose || isCatcherLocked || Boolean(addingExpressCode)}
                                                            onClick={() => void handleAddOrderToCatcher(f)}
                                                            className="rounded-lg bg-[#168579] px-3 py-1.5 font-semibold text-white disabled:opacity-40"
                                                        >
                                                            {isAdding ? 'กำลังเพิ่ม...' : editingOrderId ? 'บันทึกแก้ไข' : '+ เพิ่มเข้าบิล'}
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        )
                                    })}
                                </div>
                            </>
                        )}
                    </div>
                </section>
            </div>

            {/* Catcher Section (Bottom) */}
            <section className="rounded-2xl border border-[#DCE9E7] bg-white p-4 shadow-xs sm:p-5">
                {/* Header + Controls */}
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
                    <div>
                        <h2 className="text-base font-bold text-slate-900">บิลลูกค้า (Catcher)</h2>
                        <p className="text-xs text-slate-500">
                            ลูกค้า 1 ท่าน ต่อ 1 บิล • แสดง 3 บิลล่าสุดเสมอ
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setMoreCatchersOpen(true)}
                            className="rounded-xl border border-[#DCE9E7] bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-[#F4F8F7]"
                        >
                            ดูเพิ่มเติม
                        </button>
                        <button
                            type="button"
                            onClick={() => void createNewCatcher(true)}
                            className="rounded-xl bg-[#168579] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#126E65]"
                        >
                            + เปิดบิลใหม่
                        </button>
                    </div>
                </div>

                {/* Responsive Catcher Tabs Grid (Max 4: 3 latest + 1 from ดูเพิ่มเติม) */}
                <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                    {catchers.map((tab, idx) => {
                        const active = tab.cashCounterId === activeCatcherId
                        const paid = tab.payStatus === 2
                        const hasOrders = (tab.counts ?? 0) > 0
                        const isPinnedLatest = idx === 0
                        const isFromMoreSlot = idx === 3
                        const amountLabel = paid
                            ? `ชำระแล้ว${typeof tab.totalAmount === 'number' && tab.totalAmount > 0 ? ` (${formatBalance(tab.totalAmount)} ฿)` : ''}`
                            : hasOrders && typeof tab.totalAmount === 'number' && tab.totalAmount > 0
                                ? `${formatBalance(tab.totalAmount)} ฿`
                                : 'รอชำระ'

                        return (
                            <div
                                key={tab.cashCounterId}
                                onClick={() => handleSwitchCatcher(tab)}
                                className={`relative cursor-pointer rounded-xl border p-3 transition ${active
                                    ? 'border-[#168579] bg-[#E5F3F0]/80 ring-1 ring-[#168579]/30'
                                    : 'border-slate-200 bg-slate-50/80 hover:border-[#B6D8D3] hover:bg-[#F4F8F7]'
                                    }`}
                            >
                                {!isPinnedLatest && catchers.length > 1 && (
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation()
                                            handleRemoveCatcherTab(tab.cashCounterId)
                                        }}
                                        title="ปิดแท็บบิลนี้"
                                        className="absolute top-2.5 right-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-slate-200/80 text-[10px] font-bold text-slate-600 hover:bg-rose-500 hover:text-white"
                                    >
                                        ✕
                                    </button>
                                )}

                                <div className="flex flex-wrap items-center justify-between gap-1.5 pr-6">
                                    <div className="flex items-center gap-1.5">
                                        <span className="whitespace-nowrap text-xs font-bold text-[#183C43]">
                                            No.{tab.cashIndex || idx + 1}
                                        </span>
                                        {isPinnedLatest && (
                                            <span className="shrink-0 whitespace-nowrap rounded bg-[#168579]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#168579]">
                                                ล่าสุด
                                            </span>
                                        )}
                                        {isFromMoreSlot && (
                                            <span className="shrink-0 whitespace-nowrap rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                                                เพิ่มเติม
                                            </span>
                                        )}
                                    </div>
                                    <span
                                        className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums ${paid
                                            ? 'bg-emerald-100 text-emerald-700'
                                            : 'bg-amber-100 text-amber-800'
                                            }`}
                                    >
                                        {amountLabel}
                                    </span>
                                </div>

                                <div className="mt-2 truncate text-xs font-semibold text-slate-800">
                                    {tab.senderName ? tab.senderName : 'ยังไม่ระบุผู้ส่ง'}
                                </div>
                                <div className="mt-0.5 flex items-center justify-between text-[11px] tabular-nums text-slate-500">
                                    <span>{tab.senderMobile || '-'}</span>
                                    <span>ID: {tab.cashCounterId}</span>
                                </div>
                            </div>
                        )
                    })}
                </div>

                {/* Search & Toolbar */}
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <form
                        onSubmit={(e) => {
                            e.preventDefault()
                            void loadCatcherData(activeCatcherId, catcherSearch)
                        }}
                        className="flex min-w-0 flex-1 flex-wrap items-center gap-2"
                    >
                        <input
                            type="text"
                            value={catcherSearch}
                            onChange={(e) => setCatcherSearch(e.target.value)}
                            placeholder="ค้นหาด้วยเลขพัสดุ / ชื่อ / เบอร์โทรผู้รับ"
                            className="w-full min-w-45 max-w-sm rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-[#168579] focus:bg-white"
                        />
                        <button
                            type="submit"
                            disabled={!activeCatcherId || catcherLoading}
                            className="rounded-xl bg-[#168579] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#126E65] disabled:opacity-50"
                        >
                            ค้นหา
                        </button>
                    </form>

                    <div className="flex items-center gap-2">
                        <div ref={catcherColDropdownRef} className="relative hidden sm:block">
                            <button
                                type="button"
                                onClick={() => {
                                    if (!catcherColDropdownOpen && catcherColDropdownRef.current) {
                                        const rect = catcherColDropdownRef.current.getBoundingClientRect()
                                        const spaceBelow = window.innerHeight - rect.bottom
                                        const spaceAbove = rect.top
                                        setCatcherColDropUp(spaceBelow < 340 && spaceAbove > spaceBelow)
                                    }
                                    setCatcherColDropdownOpen((prev) => !prev)
                                }}
                                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
                            >
                                <span>แสดงคอลัมน์</span>
                                <svg
                                    viewBox="0 0 20 20"
                                    fill="currentColor"
                                    className={`size-3.5 text-slate-400 transition ${catcherColDropdownOpen ? 'rotate-180' : ''}`}
                                    aria-hidden="true"
                                >
                                    <path
                                        fillRule="evenodd"
                                        d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.168l3.71-3.938a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z"
                                        clipRule="evenodd"
                                    />
                                </svg>
                            </button>

                            {catcherColDropdownOpen && (
                                <div
                                    className={`absolute right-0 z-30 max-h-80 w-52 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-lg ${
                                        catcherColDropUp ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
                                    }`}
                                >
                                    <div className="mb-1.5 px-2 text-[11px] font-bold text-slate-400">
                                        เลือกคอลัมน์ที่แสดง
                                    </div>
                                    <div className="space-y-0.5">
                                        {(
                                            [
                                                ['carrier', 'ขนส่ง'],
                                                ['tracking', 'เลขพัสดุ'],
                                                ['shopPrice', 'ราคาขาย'],
                                                ['price', 'ราคา'],
                                                ['cost', 'ต้นทุน'],
                                                ['profit', 'กำไร'],
                                                ['codAmount', 'COD'],
                                                ['insuranceAmount', 'ประกัน'],
                                                ['payStatus', 'การชำระเงิน'],
                                                ['printStatus', 'การพิมพ์'],
                                                ['weight', 'น้ำหนัก'],
                                                ['size', 'ขนาด (ซม.)'],
                                                ['receiver', 'ผู้รับ'],
                                                ['receiverAddress', 'ที่อยู่ผู้รับ'],
                                                ['parcelDesc', 'หมายเหตุ'],
                                                ['createTime', 'เวลาสร้าง'],
                                            ] as const
                                        ).map(([key, label]) => (
                                            <label
                                                key={key}
                                                className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-slate-700 hover:bg-[#F4F8F7]"
                                            >
                                                <input
                                                    type="checkbox"
                                                    checked={catcherVisibleCols[key]}
                                                    onChange={(e) =>
                                                        setCatcherVisibleCols((prev) => ({
                                                            ...prev,
                                                            [key]: e.target.checked,
                                                        }))
                                                    }
                                                    className="accent-[#168579]"
                                                />
                                                <span>{label}</span>
                                            </label>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>

                        <button
                            type="button"
                            disabled={!activeCatcherId || catcherLoading}
                            onClick={() => void loadCatcherData(activeCatcherId, catcherSearch)}
                            className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                        >
                            {catcherLoading ? 'กำลังโหลด...' : 'รีเฟรช'}
                        </button>
                    </div>
                </div>

                {catcherOrders.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[#DCE9E7] py-10 text-center text-sm text-slate-400">
                        ยังไม่มีพัสดุใน Catcher นี้
                    </div>
                ) : (
                    <>
                        {/* Desktop Table matching /parcels */}
                        <div className="hidden overflow-hidden rounded-2xl border border-[#DCE9E7] bg-white sm:flex">
                            <div className="min-w-0 flex-1 overflow-x-auto">
                                <table className="w-full table-fixed text-left text-sm">
                                    <thead className="h-12 bg-[#F4F8F7] text-xs font-semibold text-slate-500">
                                        <tr ref={dataHeaderRowRef}>
                                            {catcherVisibleCols.carrier && <th scope="col" className="w-28 min-w-28 px-4 py-3.5">ขนส่ง</th>}
                                            {catcherVisibleCols.tracking && <th scope="col" className="w-44 min-w-44 px-4 py-3.5">เลขพัสดุ</th>}
                                            {catcherVisibleCols.shopPrice && <th scope="col" className="w-24 min-w-24 px-4 py-3.5 text-right">ราคาขาย</th>}
                                            {catcherVisibleCols.price && <th scope="col" className="w-24 min-w-24 px-4 py-3.5 text-right">ราคา</th>}
                                            {catcherVisibleCols.cost && <th scope="col" className="w-24 min-w-24 px-4 py-3.5 text-right">ต้นทุน</th>}
                                            {catcherVisibleCols.profit && <th scope="col" className="w-24 min-w-24 px-4 py-3.5 text-right">กำไร</th>}
                                            {catcherVisibleCols.codAmount && <th scope="col" className="w-24 min-w-24 px-4 py-3.5 text-right">COD</th>}
                                            {catcherVisibleCols.insuranceAmount && <th scope="col" className="w-24 min-w-24 px-4 py-3.5 text-right">ประกัน</th>}
                                            {catcherVisibleCols.payStatus && <th scope="col" className="w-28 min-w-28 px-4 py-3.5">การชำระเงิน</th>}
                                            {catcherVisibleCols.printStatus && <th scope="col" className="w-24 min-w-24 px-4 py-3.5">การพิมพ์</th>}
                                            {catcherVisibleCols.weight && <th scope="col" className="w-24 min-w-24 px-4 py-3.5 text-right">น้ำหนัก</th>}
                                            {catcherVisibleCols.size && <th scope="col" className="w-28 min-w-28 px-4 py-3.5 text-center">ขนาด (ซม.)</th>}
                                            {catcherVisibleCols.receiver && <th scope="col" className="w-44 min-w-44 px-4 py-3.5">ผู้รับ</th>}
                                            {catcherVisibleCols.receiverAddress && <th scope="col" className="w-56 min-w-56 px-4 py-3.5">ที่อยู่ผู้รับ</th>}
                                            {catcherVisibleCols.parcelDesc && <th scope="col" className="w-40 min-w-40 px-4 py-3.5">หมายเหตุ</th>}
                                            {catcherVisibleCols.createTime && <th scope="col" className="w-36 min-w-36 px-4 py-3.5">เวลาสร้าง</th>}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {catcherOrders.map((o, index) => {
                                            const orderId = o.counterOrderId || o.id
                                            const isPaid = o.payStatus === 2
                                            const profit = Number(o.userPayFee || 0) - Number(o.agentPayFee || 0)
                                            return (
                                                <tr
                                                    key={orderId}
                                                    ref={(row) => {
                                                        dataRowRefs.current[index] = row
                                                    }}
                                                    className="h-14"
                                                >
                                                    {catcherVisibleCols.carrier && (
                                                        <td className="px-4 py-2 font-medium text-slate-800">
                                                            {o.expressName || o.expressCode}
                                                        </td>
                                                    )}
                                                    {catcherVisibleCols.tracking && (
                                                        <td className="px-4 py-2 tabular-nums">
                                                            {o.expressPkgNum ? (
                                                                <span className="font-mono text-xs font-semibold tracking-[0.04em] text-[#126E65]">
                                                                    {o.expressPkgNum}
                                                                </span>
                                                            ) : (
                                                                <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                                                                    ยังไม่สร้างออเดอร์
                                                                </span>
                                                            )}
                                                        </td>
                                                    )}
                                                    {catcherVisibleCols.shopPrice && (
                                                        <td className="px-4 py-2 text-right font-extrabold tabular-nums text-[#168579]">
                                                            {typeof o.shopPrice === 'number' && o.shopPrice > 0
                                                                ? `฿${formatBalance(o.shopPrice)}`
                                                                : '-'}
                                                        </td>
                                                    )}
                                                    {catcherVisibleCols.price && (
                                                        <td className="px-4 py-2 text-right font-bold tabular-nums text-slate-900">
                                                            ฿{formatBalance(o.userPayFee)}
                                                        </td>
                                                    )}
                                                    {catcherVisibleCols.cost && (
                                                        <td className="px-4 py-2 text-right tabular-nums text-slate-600">
                                                            ฿{formatBalance(o.agentPayFee)}
                                                        </td>
                                                    )}
                                                    {catcherVisibleCols.profit && (
                                                        <td className="px-4 py-2 text-right font-semibold tabular-nums text-emerald-700">
                                                            +฿{formatBalance(profit)}
                                                        </td>
                                                    )}
                                                    {catcherVisibleCols.codAmount && (
                                                        <td className="px-4 py-2 text-right tabular-nums text-slate-700">
                                                            {o.codAmount > 0 ? `฿${formatBalance(o.codAmount)}` : '-'}
                                                        </td>
                                                    )}
                                                    {catcherVisibleCols.insuranceAmount && (
                                                        <td className="px-4 py-2 text-right tabular-nums text-slate-700">
                                                            {o.insuranceAmount > 0 ? `฿${formatBalance(o.insuranceAmount)}` : '-'}
                                                        </td>
                                                    )}
                                                    {catcherVisibleCols.payStatus && (
                                                        <td className="px-4 py-2">
                                                            <span
                                                                className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${isPaid
                                                                    ? 'bg-emerald-50 text-emerald-700'
                                                                    : 'bg-amber-50 text-amber-700'
                                                                    }`}
                                                            >
                                                                {isPaid ? 'ชำระแล้ว' : 'รอชำระ'}
                                                            </span>
                                                        </td>
                                                    )}
                                                    {catcherVisibleCols.printStatus && (
                                                        <td className="px-4 py-2 text-xs text-slate-600">
                                                            {o.printStatus === 1 ? 'พิมพ์แล้ว' : 'ยังไม่พิมพ์'}
                                                        </td>
                                                    )}
                                                    {catcherVisibleCols.weight && (
                                                        <td className="px-4 py-2 text-right text-xs tabular-nums text-slate-700">
                                                            {o.weight} กก.
                                                        </td>
                                                    )}
                                                    {catcherVisibleCols.size && (
                                                        <td className="px-4 py-2 text-center text-xs tabular-nums text-slate-700">
                                                            {o.width}×{o.length}×{o.height}
                                                        </td>
                                                    )}
                                                    {catcherVisibleCols.receiver && (
                                                        <td className="px-4 py-2">
                                                            <p className="truncate font-medium text-slate-800">
                                                                {o.recUserName}
                                                            </p>
                                                            <p className="mt-0.5 text-xs tabular-nums text-slate-500">
                                                                {o.recUserMobile}
                                                            </p>
                                                        </td>
                                                    )}
                                                    {catcherVisibleCols.receiverAddress && (
                                                        <td className="px-4 py-2">
                                                            <p className="line-clamp-2 text-xs text-slate-500">
                                                                {o.recAddress} {o.recDistrict} {o.recCity} {o.recProvince}{' '}
                                                                {o.recPostCode}
                                                            </p>
                                                        </td>
                                                    )}
                                                    {catcherVisibleCols.parcelDesc && (
                                                        <td className="px-4 py-2 text-xs text-slate-600">
                                                            <p className="line-clamp-2">{o.parcelDesc || '-'}</p>
                                                        </td>
                                                    )}
                                                    {catcherVisibleCols.createTime && (
                                                        <td className="px-4 py-2 text-xs tabular-nums text-slate-500">
                                                            {o.createTime || '-'}
                                                        </td>
                                                    )}
                                                </tr>
                                            )
                                        })}
                                    </tbody>
                                </table>
                            </div>

                            {/* Pinned Right Action Column matching /parcels */}
                            <div className="w-40 shrink-0 border-l border-[#DCE9E7] shadow">
                                <table className="w-full table-fixed text-left text-sm">
                                    <thead className="h-12 bg-[#F4F8F7] text-xs font-semibold text-slate-500">
                                        <tr ref={actionHeaderRowRef}>
                                            <th scope="col" className="px-3 py-3.5 text-center">ดำเนินการ</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {catcherOrders.map((o, index) => {
                                            const orderId = o.counterOrderId || o.id
                                            const isPaid = o.payStatus === 2
                                            return (
                                                <tr
                                                    key={orderId}
                                                    ref={(row) => {
                                                        actionRowRefs.current[index] = row
                                                    }}
                                                    className="h-14"
                                                >
                                                    <td className="px-3 py-2 align-middle">
                                                        <div className="flex items-center justify-center gap-1.5">
                                                            {isPaid ? (
                                                                <>
                                                                    <ActionIcon
                                                                        label="พิมพ์ใบปะหน้า"
                                                                        tone="primary"
                                                                        disabled={
                                                                            !o.expressPkgNum ||
                                                                            printingAction === `label-${o.expressPkgNum}`
                                                                        }
                                                                        onClick={() =>
                                                                            void handlePrintLabelByPno(o.expressPkgNum)
                                                                        }
                                                                    >
                                                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-4" aria-hidden="true">
                                                                            <path strokeLinecap="round" strokeLinejoin="round" d="M7 8V4h10v4M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2" />
                                                                            <path strokeLinecap="round" strokeLinejoin="round" d="M7 14h10v6H7z" />
                                                                        </svg>
                                                                    </ActionIcon>
                                                                    <ActionIcon
                                                                        label="รายละเอียดออเดอร์"
                                                                        onClick={() => setDetailOrder(o)}
                                                                    >
                                                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-4" aria-hidden="true">
                                                                            <circle cx="12" cy="12" r="9" />
                                                                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 11v5m0-8h.01" />
                                                                        </svg>
                                                                    </ActionIcon>
                                                                    <ActionIcon
                                                                        label="เรียกคืนพัสดุ"
                                                                        tone="danger"
                                                                        onClick={() => setRecallOrder(o)}
                                                                    >
                                                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-4" aria-hidden="true">
                                                                            <path strokeLinecap="round" strokeLinejoin="round" d="M9 14 4 9l5-5M4 9h9a7 7 0 1 1-6.3 10" />
                                                                        </svg>
                                                                    </ActionIcon>
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <ActionIcon
                                                                        label="ชำระเงินรายการนี้"
                                                                        tone="primary"
                                                                        disabled={checkingOut}
                                                                        onClick={() => requestCheckout([orderId], 0)}
                                                                    >
                                                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-4" aria-hidden="true">
                                                                            <rect x="3" y="6" width="18" height="12" rx="2" />
                                                                            <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18" />
                                                                        </svg>
                                                                    </ActionIcon>
                                                                    <ActionIcon
                                                                        label="แก้ไขออเดอร์"
                                                                        onClick={() => handleEditOrder(o)}
                                                                    >
                                                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-4" aria-hidden="true">
                                                                            <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
                                                                        </svg>
                                                                    </ActionIcon>
                                                                    <ActionIcon
                                                                        label="ลบพัสดุ"
                                                                        tone="danger"
                                                                        onClick={() => requestDeleteOrder(o)}
                                                                    >
                                                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-4" aria-hidden="true">
                                                                            <path strokeLinecap="round" strokeLinejoin="round" d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
                                                                        </svg>
                                                                    </ActionIcon>
                                                                </>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            )
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        {/* Mobile Catcher Order Cards matching /parcels */}
                        <div className="space-y-3 sm:hidden">
                            {catcherOrders.map((o) => {
                                const orderId = o.counterOrderId || o.id
                                const isPaid = o.payStatus === 2
                                return (
                                    <article
                                        key={`m-${orderId}`}
                                        className="rounded-2xl border border-[#DCE9E7] bg-white p-4"
                                    >
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="min-w-0">
                                                <p className="text-sm font-bold text-slate-900">
                                                    {o.expressName || o.expressCode}
                                                </p>
                                                <p className="mt-0.5 text-xs tabular-nums text-slate-500">
                                                    {o.expressPkgNum || 'เพิ่มไว้ยังไม่ได้สร้างออเดอร์'}
                                                </p>
                                            </div>
                                            <span
                                                className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${isPaid
                                                    ? 'bg-emerald-50 text-emerald-700'
                                                    : 'bg-amber-50 text-amber-700'
                                                    }`}
                                            >
                                                {isPaid ? 'ชำระแล้ว' : 'รอชำระ'}
                                            </span>
                                        </div>

                                        <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-xs">
                                            <div>
                                                <p className="text-slate-500">ผู้รับ</p>
                                                <p className="mt-0.5 truncate font-semibold text-slate-800">
                                                    {o.recUserName}
                                                </p>
                                                <p className="tabular-nums text-slate-500">{o.recUserMobile}</p>
                                            </div>
                                            <div className="text-right">
                                                <p className="text-slate-500">ราคา / น้ำหนัก</p>
                                                <p className="mt-0.5 text-sm font-extrabold tabular-nums text-[#183C43]">
                                                    {typeof o.shopPrice === 'number' && o.shopPrice > 0 ? (
                                                        <span className="text-[#168579]">
                                                            ฿{formatBalance(o.shopPrice)}{' '}
                                                            <span className="text-[11px] font-medium text-slate-500">
                                                                (฿{formatBalance(o.userPayFee)})
                                                            </span>
                                                        </span>
                                                    ) : (
                                                        `฿${formatBalance(o.userPayFee)}`
                                                    )}
                                                </p>
                                                <p className="tabular-nums text-slate-500">
                                                    {o.weight} กก. • {o.width}×{o.length}×{o.height}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="mt-2 truncate text-xs text-slate-500">
                                            {o.recAddress} {o.recDistrict} {o.recCity} {o.recProvince} {o.recPostCode}
                                        </div>

                                        <div className="mt-3 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3 text-xs">
                                            {isPaid ? (
                                                <>
                                                    <button
                                                        type="button"
                                                        disabled={
                                                            !o.expressPkgNum ||
                                                            printingAction === `label-${o.expressPkgNum}`
                                                        }
                                                        onClick={() => void handlePrintLabelByPno(o.expressPkgNum)}
                                                        className="rounded-lg bg-[#E5F3F0] px-3 py-1.5 font-semibold text-[#168579]"
                                                    >
                                                        พิมพ์ใบปะหน้า
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setDetailOrder(o)}
                                                        className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-slate-700"
                                                    >
                                                        รายละเอียด
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setRecallOrder(o)}
                                                        className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 font-semibold text-rose-700"
                                                    >
                                                        เรียกคืน
                                                    </button>
                                                </>
                                            ) : (
                                                <>
                                                    <button
                                                        type="button"
                                                        disabled={checkingOut}
                                                        onClick={() => requestCheckout([orderId], 0)}
                                                        className="rounded-lg bg-[#168579] px-3 py-1.5 font-semibold text-white"
                                                    >
                                                        ชำระเงิน
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleEditOrder(o)}
                                                        className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-slate-700"
                                                    >
                                                        แก้ไข
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => requestDeleteOrder(o)}
                                                        className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 font-semibold text-rose-700"
                                                    >
                                                        ลบ
                                                    </button>
                                                </>
                                            )}
                                        </div>
                                    </article>
                                )
                            })}
                        </div>
                    </>
                )}

                {/* Catcher Footer */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#DCE9E7] bg-[#F4F8F7] px-4 py-3.5">
                    <div className="flex flex-wrap items-baseline gap-4">
                        <div>
                            <span className="text-xs font-semibold text-slate-500">ราคารวม</span>
                            <div className="text-2xl font-extrabold tabular-nums text-[#183C43]">
                                ฿{formatBalance(totalPriceDisplay)}
                            </div>
                        </div>
                        {catcherOrders.some((o) => typeof o.shopPrice === 'number' && o.shopPrice > 0) && (
                            <div>
                                <span className="text-xs font-semibold text-slate-500">รวมราคาขาย (หน้าร้าน)</span>
                                <div className="text-2xl font-extrabold tabular-nums text-[#168579]">
                                    ฿{formatBalance(
                                        catcherOrders.reduce(
                                            (sum, o) => sum + Number(o.shopPrice || o.userPayFee || 0),
                                            0,
                                        ),
                                    )}
                                </div>
                            </div>
                        )}
                        {counterPrice && typeof counterPrice.rebateFee === 'number' && (
                            <div className="text-xs text-slate-600">
                                ต้นทุน:{' '}
                                <span className="font-semibold tabular-nums">
                                    ฿{formatBalance(counterPrice.agentTotalFee ?? 0)}
                                </span>{' '}
                                • กำไร:{' '}
                                <span className="font-semibold tabular-nums text-emerald-700">
                                    +฿{formatBalance(counterPrice.rebateFee)}
                                </span>
                            </div>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                        {isCatcherPaid && (
                            <>
                                <button
                                    type="button"
                                    disabled={printingAction === 'receipt'}
                                    onClick={() => void handlePrintReceiptCatcher()}
                                    className="rounded-xl border border-[#168579] bg-white px-4 py-2.5 text-sm font-semibold text-[#168579] transition hover:bg-[#E5F3F0] disabled:opacity-50"
                                >
                                    {printingAction === 'receipt' ? 'กำลังสร้างใบเสร็จ...' : 'พิมพ์ใบเสร็จ'}
                                </button>
                                <button
                                    type="button"
                                    disabled={printingAction === 'all-labels'}
                                    onClick={() => void handlePrintAllLabelsCatcher()}
                                    className="rounded-xl border border-[#168579] bg-white px-4 py-2.5 text-sm font-semibold text-[#168579] transition hover:bg-[#E5F3F0] disabled:opacity-50"
                                >
                                    {printingAction === 'all-labels'
                                        ? 'กำลังสร้างใบปะหน้า...'
                                        : 'พิมพ์ใบปะหน้า (รวมทั้งหมด)'}
                                </button>
                            </>
                        )}

                        {!isCatcherPaid && (
                            <button
                                type="button"
                                disabled={checkingOut || catcherOrders.length === 0}
                                onClick={() => requestCheckout(checkoutOrderIds, 1)}
                                className="rounded-xl bg-[#168579] px-6 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-[#126E65] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {checkingOut ? 'กำลังชำระเงิน...' : 'ชำระเงิน'}
                            </button>
                        )}
                    </div>
                </div>
            </section>

            {/* Modals */}
            <MoreCatchersModal
                open={moreCatchersOpen}
                onClose={() => setMoreCatchersOpen(false)}
                onSelect={handleSelectMoreCatcher}
            />
            <BoxSizeModal
                open={boxModalOpen}
                onClose={() => setBoxModalOpen(false)}
                initialItems={boxSizes}
                initialTotal={boxSizesTotal}
                onSelect={(w, l, h) => {
                    setWidth(String(w))
                    setLength(String(l))
                    setHeight(String(h))
                }}
            />

            <CodItemModal
                open={codModalOpen}
                onClose={() => setCodModalOpen(false)}
                item={codItem}
                categoryName={selectedCategoryName}
                codAmount={Number(codAmount || 0)}
                parcelWeight={Number(weight || 0)}
                onSave={(updated) => {
                    setCodItem(updated)
                    setCodItemCustomized(true)
                }}
            />

            <CodAccountModal
                open={Boolean(codAccountModal)}
                carrierName={codAccountModal?.carrier.expressName ?? ''}
                codAmount={Number(codAmount || 0)}
                accounts={codAccountModal?.accounts ?? []}
                onClose={() => setCodAccountModal(null)}
                onConfirm={(account) => {
                    if (!codAccountModal) return
                    const targetCarrier = codAccountModal.carrier
                    setCodAccountModal(null)
                    void submitOrderToCatcher(targetCarrier, account.id, account.codAccountId)
                }}
            />

            <AgreementModal
                title={agreementModal?.title ?? ''}
                html={agreementModal?.html ?? ''}
                onClose={() => setAgreementModal(null)}
            />

            <OrderDetailModal order={detailOrder} onClose={() => setDetailOrder(null)} />

            <RecallOrderModal
                order={recallOrder}
                onClose={() => setRecallOrder(null)}
                onSuccess={() => {
                    showToast('success', 'เรียกคืนพัสดุเรียบร้อยแล้ว')
                    void loadCatcherData(activeCatcherId)
                    void infoStore.fetch()
                }}
            />

            <ConfirmModal
                open={Boolean(confirmModal)}
                title={confirmModal?.title ?? ''}
                description={confirmModal?.description ?? ''}
                confirmLabel={confirmModal?.confirmLabel}
                tone={confirmModal?.tone}
                loading={confirmLoading}
                onClose={() => {
                    if (!confirmLoading) setConfirmModal(null)
                }}
                onConfirm={() => {
                    if (!confirmModal || confirmLoading) return
                    setConfirmLoading(true)
                    void confirmModal.onConfirm().finally(() => {
                        setConfirmLoading(false)
                        setConfirmModal(null)
                    })
                }}
            />
        </div>
    )
}
