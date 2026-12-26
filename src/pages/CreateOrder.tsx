import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
    AgreementModal,
    BoxSizeModal,
    CodItemModal,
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
    CashCounterOrderItem,
    CashCounterOrderListResult,
    CheckoutCounterResult,
    CodInfoResult,
    DeleteCounterOrderResult,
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

const CATCHERS_STORAGE_KEY = 'mysave_create_order_catchers_v1'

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
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-[#168579] disabled:bg-slate-100 disabled:text-slate-500"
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
        name: '.',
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
    const [addingExpressCode, setAddingExpressCode] = useState<string | null>(null)
    const [visibleCols, setVisibleCols] = useState({
        carrier: true,
        price: true,
        profit: true,
        duration: true,
        cost: true,
        terms: true,
    })

    // Modals & notifications
    const [boxModalOpen, setBoxModalOpen] = useState(false)
    const [codModalOpen, setCodModalOpen] = useState(false)
    const [agreementModal, setAgreementModal] = useState<{ title: string; html: string } | null>(null)
    const [detailOrder, setDetailOrder] = useState<CashCounterOrderItem | null>(null)
    const [recallOrder, setRecallOrder] = useState<CashCounterOrderItem | null>(null)
    const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
    const [checkingOut, setCheckingOut] = useState(false)
    const [printingAction, setPrintingAction] = useState<string | null>(null)

    const showToast = useCallback((type: 'success' | 'error', text: string) => {
        setToast({ type, text })
    }, [])

    useEffect(() => {
        if (!toast) return
        const t = setTimeout(() => setToast(null), 4500)
        return () => clearTimeout(t)
    }, [toast])

    // Close dropdowns on outside click
    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (senderBoxRef.current && !senderBoxRef.current.contains(e.target as Node)) {
                setSenderDropdownOpen(false)
            }
            if (recBoxRef.current && !recBoxRef.current.contains(e.target as Node)) {
                setRecDropdownOpen(false)
            }
        }
        document.addEventListener('mousedown', handler)
        return () => document.removeEventListener('mousedown', handler)
    }, [])

    // Load article categories
    useEffect(() => {
        fetch('/api/mysave/article-category', { credentials: 'include' })
            .then((r) => r.json() as Promise<ArticleCategoryResult>)
            .then((json) => {
                if (json.code === 200 && Array.isArray(json.data) && json.data.length > 0) {
                    setCategories(json.data)
                }
            })
            .catch(() => {})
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

    const persistCatchers = useCallback((list: CatcherTab[]) => {
        try {
            localStorage.setItem(CATCHERS_STORAGE_KEY, JSON.stringify(list))
        } catch {
            // ignore
        }
    }, [])

    const loadCatcherData = useCallback(
        async (cashCounterId: string) => {
            if (!cashCounterId) return
            setCatcherLoading(true)
            try {
                const [orderRes, priceRes] = await Promise.all([
                    fetch('/api/mysave/cashcounter/order-list', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'include',
                        body: JSON.stringify({ cashCounterId, searchWord: '' }),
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
                    const allPaid = orders.length > 0 && orders.every((o) => o.payStatus === 2)
                    const resolvedPayStatus = entity.payStatus === 2 || allPaid ? 2 : 1
                    setCatcherPayStatus(resolvedPayStatus)

                    const hasSavedSender = Boolean(entity.senderMobile && entity.senderName)
                    setCatcherSenderSaved(hasSavedSender)
                    if (hasSavedSender) {
                        setSender({
                            mobile: entity.senderMobile,
                            name: entity.senderName,
                            address: entity.senderAddress,
                            district: entity.senderDistrict,
                            city: entity.senderCity,
                            province: entity.senderProvince,
                            postCode: entity.senderPostCode,
                            areaCode: entity.senderAreaCode,
                            idCardNum: entity.senderTaxNum,
                        })
                    }

                    setCatchers((prev) => {
                        const updated = prev.map((c) =>
                            c.cashCounterId === cashCounterId
                                ? {
                                      ...c,
                                      payStatus: resolvedPayStatus,
                                      senderName: entity.senderName || c.senderName,
                                      counts: orders.length,
                                  }
                                : c,
                        )
                        persistCatchers(updated)
                        return updated
                    })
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
        [persistCatchers, showToast],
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
                    setCatchers((prev) => {
                        const next = [...prev, newTab]
                        persistCatchers(next)
                        return next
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
        [persistCatchers, showToast],
    )

    // Initialize catchers from localStorage or create first one
    useEffect(() => {
        let initial: CatcherTab[] = []
        try {
            const raw = localStorage.getItem(CATCHERS_STORAGE_KEY)
            if (raw) {
                const parsed = JSON.parse(raw) as CatcherTab[]
                if (Array.isArray(parsed)) initial = parsed
            }
        } catch {
            // ignore
        }
        if (initial.length > 0) {
            setCatchers(initial)
            const firstId = initial[initial.length - 1].cashCounterId
            setActiveCatcherId(firstId)
            void loadCatcherData(firstId)
        } else {
            void createNewCatcher(false)
        }
    }, [createNewCatcher, loadCatcherData])

    const handleSwitchCatcher = (tab: CatcherTab) => {
        if (tab.cashCounterId === activeCatcherId) return
        setActiveCatcherId(tab.cashCounterId)
        setSender(EMPTY_SENDER)
        setEditingOrderId(null)
        setFreightList([])
        void loadCatcherData(tab.cashCounterId)
    }

    const handleRemoveCatcherTab = (cashCounterId: string) => {
        setCatchers((prev) => {
            const filtered = prev.filter((c) => c.cashCounterId !== cashCounterId)
            persistCatchers(filtered)
            if (activeCatcherId === cashCounterId) {
                if (filtered.length > 0) {
                    const nextTab = filtered[filtered.length - 1]
                    setActiveCatcherId(nextTab.cashCounterId)
                    setSender(EMPTY_SENDER)
                    void loadCatcherData(nextTab.cashCounterId)
                } else {
                    void createNewCatcher(true)
                }
            }
            return filtered
        })
    }

    // Sender mobile search
    useEffect(() => {
        const q = sender.mobile.trim()
        if (!senderDropdownOpen || q.length < 3) {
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

    // Receiver mobile search
    useEffect(() => {
        const q = receiver.mobile.trim()
        if (!recDropdownOpen || q.length < 3) {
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
            mobile: rec.mobile,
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
            mobile: rec.mobile,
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
                setFreightList(json.data)
                if (json.data.length === 0) {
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
                        senderPct: formatRegionLabel(sender),
                    }),
                }).then((r) => r.json())) as UpdateCounterSenderResult
                if (senderRes.code === 200) {
                    setCatcherSenderSaved(true)
                }
            }

            // 2. If COD > 0, resolve COD account info for this carrier
            const codVal = Number(codAmount || 0)
            let codInfoId = '0'
            let codAccountId = ''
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
                    codInfoId = codRes.data[0].id
                    codAccountId = codRes.data[0].codAccountId
                } else {
                    showToast(
                        'error',
                        codRes.msg || `เบอร์ผู้ส่งยังไม่ได้ลงทะเบียน COD กับขนส่ง ${carrier.expressName}`,
                    )
                    setAddingExpressCode(null)
                    return
                }
            }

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
                                  name: codItem.name.trim() || '.',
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
        if (!window.confirm('ยืนยันลบพัสดุนี้ออกจาก Catcher?')) return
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

    const handleEditOrder = (order: CashCounterOrderItem) => {
        setEditingOrderId(order.counterOrderId || order.id)
        setReceiver({
            mobile: order.recUserMobile,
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

    const handleCheckout = async (orderIds?: string[]) => {
        const targetIds =
            orderIds ?? catcherOrders.filter((o) => o.payStatus !== 2).map((o) => o.counterOrderId || o.id)
        if (targetIds.length === 0) {
            showToast('error', 'ไม่มีรายการที่รอชำระเงิน')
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
                    senderMobile: sender.mobile,
                    senderName: sender.name,
                    senderPct: formatRegionLabel(sender),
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
                await Promise.all([loadCatcherData(activeCatcherId), infoStore.fetch()])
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
                window.open(res.data.url, '_blank', 'noopener,noreferrer')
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
                window.open(res.data.url, '_blank', 'noopener,noreferrer')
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

    const hasPaidOrders = catcherOrders.some((o) => o.payStatus === 2)
    const hasUnpaidOrders = catcherOrders.some((o) => o.payStatus !== 2)
    const totalPriceDisplay =
        counterPrice?.userTotalFee ?? catcherOrders.reduce((sum, o) => sum + Number(o.userPayFee || 0), 0)

    return (
        <div className="mx-auto max-w-7xl space-y-5 pb-12">
            {/* Toast */}
            {toast && (
                <div
                    className={`fixed right-5 bottom-5 z-50 rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-lg ${
                        toast.type === 'success' ? 'bg-[#168579]' : 'bg-rose-600'
                    }`}
                >
                    {toast.text}
                </div>
            )}

            {/* Catcher Tabs Bar */}
            <div className="rounded-2xl border border-[#DCE9E7] bg-white p-3.5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                        {catchers.map((tab, idx) => {
                            const active = tab.cashCounterId === activeCatcherId
                            const paid = tab.payStatus === 2
                            return (
                                <div
                                    key={tab.cashCounterId}
                                    className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 text-sm transition ${
                                        active
                                            ? 'border-[#168579] bg-[#E5F3F0] font-semibold text-[#183C43]'
                                            : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                                    }`}
                                >
                                    <button
                                        type="button"
                                        onClick={() => handleSwitchCatcher(tab)}
                                        className="flex items-center gap-2"
                                    >
                                        <span>บิล #{idx + 1}</span>
                                        {tab.senderName && (
                                            <span className="max-w-[120px] truncate text-xs text-slate-500">
                                                ({tab.senderName})
                                            </span>
                                        )}
                                        <span
                                            className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
                                                paid
                                                    ? 'bg-emerald-100 text-emerald-700'
                                                    : 'bg-amber-100 text-amber-700'
                                            }`}
                                        >
                                            {paid ? 'ชำระแล้ว' : 'รอชำระ'}
                                        </span>
                                        {typeof tab.counts === 'number' && tab.counts > 0 && (
                                            <span className="rounded-full bg-[#168579] px-1.5 py-0.5 text-[11px] tabular-nums text-white">
                                                {tab.counts}
                                            </span>
                                        )}
                                    </button>
                                    {catchers.length > 1 && (
                                        <button
                                            type="button"
                                            onClick={() => handleRemoveCatcherTab(tab.cashCounterId)}
                                            title="ปิดแท็บ Catcher"
                                            className="ml-1 rounded p-0.5 text-xs text-slate-400 hover:bg-white/70 hover:text-rose-600"
                                        >
                                            ✕
                                        </button>
                                    )}
                                </div>
                            )
                        })}
                    </div>

                    <button
                        type="button"
                        onClick={() => void createNewCatcher(true)}
                        className="rounded-xl bg-[#168579] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#126E65]"
                    >
                        + เพิ่ม Catcher
                    </button>
                </div>

                {isCatcherLocked && (
                    <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800">
                        Catcher นี้ชำระเงิน (Checkout) เรียบร้อยแล้ว ไม่สามารถเพิ่มหรือแก้ไขพัสดุได้ — กด{' '}
                        <span className="font-bold">+ เพิ่ม Catcher</span> เพื่อสร้างบิลลูกค้าคนถัดไป
                    </div>
                )}
            </div>

            {/* STEP 1 & STEP 2 */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                {/* STEP 1: Sender */}
                <section className="rounded-2xl border border-[#DCE9E7] bg-white p-5 shadow-xs">
                    <div className="mb-4 flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#168579] text-xs font-bold text-white">
                                1
                            </span>
                            <div>
                                <h2 className="text-base font-bold text-slate-900">STEP 1 ผู้ส่ง</h2>
                                <p className="text-xs text-slate-500">
                                    ข้อมูลผู้ส่งจะถูกเก็บไว้จนกว่าจะเพิ่ม Catcher ใหม่
                                </p>
                            </div>
                        </div>
                        {catcherSenderSaved && (
                            <span className="rounded-lg bg-[#E5F3F0] px-2 py-1 text-xs font-semibold text-[#168579]">
                                บันทึกใน Catcher แล้ว
                            </span>
                        )}
                    </div>

                    <div className="space-y-3">
                        <div ref={senderBoxRef} className="relative">
                            <label className="mb-1 block text-xs font-semibold text-slate-700">
                                เบอร์มือถือผู้ส่ง <span className="text-rose-500">*</span>
                            </label>
                            <input
                                type="tel"
                                disabled={isCatcherLocked}
                                value={sender.mobile}
                                onFocus={() => setSenderDropdownOpen(true)}
                                onChange={(e) => {
                                    setSender((p) => ({ ...p, mobile: e.target.value }))
                                    setSenderDropdownOpen(true)
                                }}
                                placeholder="กรอกเบอร์มือถือเพื่อค้นหาอัตโนมัติ (3 ตัวขึ้นไป)"
                                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm tabular-nums outline-none focus:border-[#168579] disabled:bg-slate-100"
                            />
                            {senderDropdownOpen &&
                                !isCatcherLocked &&
                                sender.mobile.trim().length >= 3 &&
                                (senderSearching || senderAddresses.length > 0) && (
                                    <div className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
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

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                                <label className="mb-1 block text-xs font-semibold text-slate-700">
                                    ชื่อ-สกุล ผู้ส่ง <span className="text-rose-500">*</span>
                                </label>
                                <input
                                    type="text"
                                    disabled={isCatcherLocked}
                                    value={sender.name}
                                    onChange={(e) => setSender((p) => ({ ...p, name: e.target.value }))}
                                    placeholder="ชื่อ-สกุล"
                                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#168579] disabled:bg-slate-100"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-xs font-semibold text-slate-700">
                                    เลขบัตรประชาชน <span className="text-rose-500">*</span>
                                </label>
                                <input
                                    type="text"
                                    disabled={isCatcherLocked}
                                    value={sender.idCardNum ?? ''}
                                    onChange={(e) => setSender((p) => ({ ...p, idCardNum: e.target.value }))}
                                    placeholder="เลขบัตรประชาชน 13 หลัก"
                                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums outline-none focus:border-[#168579] disabled:bg-slate-100"
                                />
                            </div>
                        </div>

                        <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-700">
                                พื้นที่บริการ (ตำบล / อำเภอ / จังหวัด / รหัสไปรษณีย์){' '}
                                <span className="text-rose-500">*</span>
                            </label>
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

                        <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-700">
                                ที่อยู่ผู้ส่ง <span className="text-rose-500">*</span>
                            </label>
                            <input
                                type="text"
                                disabled={isCatcherLocked}
                                value={sender.address}
                                onChange={(e) => setSender((p) => ({ ...p, address: e.target.value }))}
                                placeholder="บ้านเลขที่ หมู่ ซอย ถนน"
                                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#168579] disabled:bg-slate-100"
                            />
                        </div>
                    </div>
                </section>

                {/* STEP 2: Receiver */}
                <section className="rounded-2xl border border-[#DCE9E7] bg-white p-5 shadow-xs">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#168579] text-xs font-bold text-white">
                                2
                            </span>
                            <div>
                                <h2 className="text-base font-bold text-slate-900">STEP 2 ผู้รับ</h2>
                                <p className="text-xs text-slate-500">ล้างข้อมูลอัตโนมัติหลังเพิ่มพัสดุ (ยกเว้นติ๊กผู้รับคนเดียวกัน)</p>
                            </div>
                        </div>

                        <div className="flex items-center gap-2.5">
                            <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50">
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
                                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                            >
                                ล้างข้อมูลผู้รับ
                            </button>
                        </div>
                    </div>

                    <div className="space-y-3">
                        <div ref={recBoxRef} className="relative">
                            <label className="mb-1 block text-xs font-semibold text-slate-700">
                                เบอร์มือถือผู้รับ <span className="text-rose-500">*</span>
                            </label>
                            <input
                                type="tel"
                                disabled={isCatcherLocked}
                                value={receiver.mobile}
                                onFocus={() => setRecDropdownOpen(true)}
                                onChange={(e) => {
                                    setReceiver((p) => ({ ...p, mobile: e.target.value }))
                                    setRecDropdownOpen(true)
                                }}
                                placeholder="กรอกเบอร์มือถือผู้รับเพื่อค้นหา (3 ตัวขึ้นไป)"
                                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm tabular-nums outline-none focus:border-[#168579] disabled:bg-slate-100"
                            />
                            {recDropdownOpen &&
                                !isCatcherLocked &&
                                receiver.mobile.trim().length >= 3 &&
                                (recSearching || recAddresses.length > 0) && (
                                    <div className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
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

                        <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-700">
                                ชื่อ-สกุล ผู้รับ <span className="text-rose-500">*</span>
                            </label>
                            <input
                                type="text"
                                disabled={isCatcherLocked}
                                value={receiver.name}
                                onChange={(e) => setReceiver((p) => ({ ...p, name: e.target.value }))}
                                placeholder="ชื่อ-สกุล ผู้รับ"
                                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#168579] disabled:bg-slate-100"
                            />
                        </div>

                        <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-700">
                                พื้นที่บริการ (ตำบล / อำเภอ / จังหวัด / รหัสไปรษณีย์){' '}
                                <span className="text-rose-500">*</span>
                            </label>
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

                        <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-700">
                                ที่อยู่ผู้รับ <span className="text-rose-500">*</span>
                            </label>
                            <input
                                type="text"
                                disabled={isCatcherLocked}
                                value={receiver.address}
                                onChange={(e) => setReceiver((p) => ({ ...p, address: e.target.value }))}
                                placeholder="บ้านเลขที่ หมู่ ซอย ถนน"
                                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#168579] disabled:bg-slate-100"
                            />
                        </div>
                    </div>
                </section>
            </div>

            {/* STEP 3: Parcel */}
            <section className="rounded-2xl border border-[#DCE9E7] bg-white p-5 shadow-xs">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#168579] text-xs font-bold text-white">
                            3
                        </span>
                        <div>
                            <h2 className="text-base font-bold text-slate-900">STEP 3 พัสดุ</h2>
                            <p className="text-xs text-slate-500">
                                {editingOrderId
                                    ? `กำลังแก้ไขออเดอร์ #${editingOrderId}`
                                    : 'ระบุประเภทสินค้า ขนาด น้ำหนัก และบริการเสริม'}
                            </p>
                        </div>
                    </div>
                    {editingOrderId && (
                        <button
                            type="button"
                            onClick={() => setEditingOrderId(null)}
                            className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                        >
                            ยกเลิกโหมดแก้ไขออเดอร์
                        </button>
                    )}
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">ประเภทสินค้า</label>
                        <select
                            disabled={isCatcherLocked}
                            value={parcelCategory}
                            onChange={(e) => setParcelCategory(Number(e.target.value))}
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#168579] disabled:bg-slate-100"
                        >
                            {categoryOptions.map((c) => (
                                <option key={c.code} value={c.code}>
                                    {c.name}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="sm:col-span-2">
                        <div className="mb-1 flex items-center justify-between">
                            <label className="text-xs font-semibold text-slate-700">
                                ขนาด (ซม.) กว้าง × ยาว × สูง <span className="text-rose-500">*</span>
                            </label>
                            <button
                                type="button"
                                disabled={isCatcherLocked}
                                onClick={() => setBoxModalOpen(true)}
                                className="text-xs font-semibold text-[#168579] hover:underline disabled:opacity-50"
                            >
                                📦 เลือกขนาดกล่องในระบบ
                            </button>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                            <input
                                type="number"
                                min={1}
                                step="any"
                                disabled={isCatcherLocked}
                                value={width}
                                onChange={(e) => setWidth(e.target.value)}
                                placeholder="กว้าง"
                                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums outline-none focus:border-[#168579] disabled:bg-slate-100"
                            />
                            <input
                                type="number"
                                min={1}
                                step="any"
                                disabled={isCatcherLocked}
                                value={length}
                                onChange={(e) => setLength(e.target.value)}
                                placeholder="ยาว"
                                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums outline-none focus:border-[#168579] disabled:bg-slate-100"
                            />
                            <input
                                type="number"
                                min={1}
                                step="any"
                                disabled={isCatcherLocked}
                                value={height}
                                onChange={(e) => setHeight(e.target.value)}
                                placeholder="สูง"
                                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums outline-none focus:border-[#168579] disabled:bg-slate-100"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                            น้ำหนัก (กก.) ทศนิยม 3 หลัก <span className="text-rose-500">*</span>
                        </label>
                        <input
                            type="number"
                            min="0.001"
                            step="0.001"
                            disabled={isCatcherLocked}
                            value={weight}
                            onChange={(e) => setWeight(e.target.value)}
                            placeholder="เช่น 0.225"
                            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums outline-none focus:border-[#168579] disabled:bg-slate-100"
                        />
                    </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">ยอด COD (บาท)</label>
                        <div className="flex items-center gap-2">
                            <input
                                type="number"
                                min={0}
                                step="any"
                                disabled={isCatcherLocked}
                                value={codAmount}
                                onChange={(e) => setCodAmount(e.target.value)}
                                placeholder="0 (หากไม่มี COD)"
                                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums outline-none focus:border-[#168579] disabled:bg-slate-100"
                            />
                            {Number(codAmount || 0) > 0 && (
                                <button
                                    type="button"
                                    disabled={isCatcherLocked}
                                    onClick={() => setCodModalOpen(true)}
                                    className={`shrink-0 rounded-xl px-3 py-2 text-xs font-semibold text-white transition ${
                                        codItemCustomized
                                            ? 'bg-[#168579] hover:bg-[#126E65]'
                                            : 'bg-amber-600 hover:bg-amber-700'
                                    }`}
                                >
                                    เพิ่ม/แก้ไข ข้อมูลสินค้า *
                                </button>
                            )}
                        </div>
                    </div>

                    <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">ข้อมูลหมายเหตุ</label>
                        <input
                            type="text"
                            disabled={isCatcherLocked}
                            value={parcelDesc}
                            onChange={(e) => setParcelDesc(e.target.value)}
                            placeholder="หมายเหตุเพิ่มเติม (ถ้ามี)"
                            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#168579] disabled:bg-slate-100"
                        />
                    </div>

                    <div>
                        <div className="mb-1 flex items-center gap-2">
                            <label className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-700">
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
                                ประกันพัสดุ (มูลค่าสินค้า)
                            </label>
                        </div>
                        {hasInsurance && (
                            <input
                                type="number"
                                min={1}
                                disabled={isCatcherLocked}
                                value={parcelPrice}
                                onChange={(e) => setParcelPrice(e.target.value)}
                                placeholder="ระบุมูลค่าประกันพัสดุ (บาท)"
                                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums outline-none focus:border-[#168579] disabled:bg-slate-100"
                            />
                        )}
                    </div>
                </div>

                {/* Required checkboxes */}
                <div className="mt-4 flex flex-col gap-2 rounded-xl border border-slate-100 bg-[#F4F8F7] p-3.5 text-sm">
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

            {/* STEP 4: Calculate Price */}
            <section className="rounded-2xl border border-[#DCE9E7] bg-white p-5 shadow-xs">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#168579] text-xs font-bold text-white">
                            4
                        </span>
                        <div>
                            <h2 className="text-base font-bold text-slate-900">STEP 4 คำนวณราคา</h2>
                            <p className="text-xs text-slate-500">ดับเบิ้ลคลิกที่แถวขนส่งเพื่อเพิ่มออเดอร์เข้า Catcher</p>
                        </div>
                    </div>

                    <button
                        type="button"
                        disabled={calculating || isCatcherLocked}
                        onClick={() => void handleCalculatePrice()}
                        className="rounded-xl bg-[#168579] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#126E65] disabled:opacity-50"
                    >
                        {calculating ? 'กำลังคำนวณราคา...' : 'คำนวณราคา'}
                    </button>
                </div>

                {/* Column toggles */}
                <div className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2 text-xs text-slate-700">
                    <span className="font-bold text-slate-500">แสดงคอลัมน์:</span>
                    {(
                        [
                            ['carrier', 'บริษัทขนส่ง'],
                            ['price', 'ค่าขนส่ง'],
                            ['profit', 'รายได้'],
                            ['duration', 'ระยะเวลา'],
                            ['cost', 'ต้นทุน'],
                            ['terms', 'เงื่อนไข'],
                        ] as const
                    ).map(([key, label]) => (
                        <label key={key} className="flex cursor-pointer items-center gap-1.5">
                            <input
                                type="checkbox"
                                checked={visibleCols[key]}
                                onChange={(e) =>
                                    setVisibleCols((prev) => ({ ...prev, [key]: e.target.checked }))
                                }
                                className="accent-[#168579]"
                            />
                            <span>{label}</span>
                        </label>
                    ))}
                </div>

                {freightList.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-sm text-slate-400">
                        กรอกข้อมูล STEP 1-3 แล้วกดปุ่ม &ldquo;คำนวณราคา&rdquo; เพื่อเปรียบเทียบราคาขนส่ง
                    </div>
                ) : (
                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                        <table className="w-full min-w-[680px] text-left text-sm">
                            <thead className="bg-[#F4F8F7] text-xs font-semibold text-slate-600">
                                <tr>
                                    {visibleCols.carrier && <th className="px-4 py-3">บริษัทขนส่ง</th>}
                                    {visibleCols.price && <th className="px-4 py-3 text-right">ค่าขนส่ง</th>}
                                    {visibleCols.cost && <th className="px-4 py-3 text-right">ต้นทุน</th>}
                                    {visibleCols.profit && <th className="px-4 py-3 text-right">รายได้</th>}
                                    {visibleCols.duration && <th className="px-4 py-3 text-center">ระยะเวลา</th>}
                                    {visibleCols.terms && <th className="px-4 py-3 text-center">เงื่อนไข</th>}
                                    <th className="px-4 py-3 text-right">เลือก</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {freightList.map((f) => {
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
                                            className={`select-none transition ${
                                                f.canChoose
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
                )}
            </section>

            {/* Catcher Table & Footer */}
            <section className="rounded-2xl border border-[#DCE9E7] bg-white p-5 shadow-xs">
                <div className="mb-4 flex items-center justify-between">
                    <div>
                        <h2 className="text-base font-bold text-slate-900">รายการพัสดุใน Catcher</h2>
                        <p className="text-xs tabular-nums text-slate-500">
                            รหัส Catcher: {activeCatcherId || '-'} • {catcherOrders.length} รายการ
                        </p>
                    </div>
                    <button
                        type="button"
                        disabled={!activeCatcherId || catcherLoading}
                        onClick={() => void loadCatcherData(activeCatcherId)}
                        className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                    >
                        {catcherLoading ? 'กำลังโหลด...' : 'รีเฟรช'}
                    </button>
                </div>

                {catcherOrders.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-400">
                        ยังไม่มีพัสดุใน Catcher นี้
                    </div>
                ) : (
                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                        <table className="w-full min-w-[1050px] text-left text-xs">
                            <thead className="bg-[#F4F8F7] font-semibold text-slate-600">
                                <tr>
                                    <th className="px-3 py-3">บริษัทขนส่ง</th>
                                    <th className="px-3 py-3">เลขพัสดุ</th>
                                    <th className="px-3 py-3 text-right">ราคา</th>
                                    <th className="px-3 py-3 text-center">การชำระเงิน</th>
                                    <th className="px-3 py-3 text-center">การพิมพ์</th>
                                    <th className="px-3 py-3 text-right">น้ำหนัก (กก.)</th>
                                    <th className="px-3 py-3 text-center">ขนาด (ซม.)</th>
                                    <th className="px-3 py-3">เบอร์ผู้รับ</th>
                                    <th className="px-3 py-3">ชื่อผู้รับ</th>
                                    <th className="px-3 py-3">ที่อยู่ผู้รับ</th>
                                    <th className="px-3 py-3 text-right">ดำเนินการ</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {catcherOrders.map((o) => {
                                    const orderId = o.counterOrderId || o.id
                                    const isPaid = o.payStatus === 2
                                    return (
                                        <tr key={orderId} className="hover:bg-slate-50/70">
                                            <td className="px-3 py-3 font-bold text-slate-900">
                                                {o.expressName || o.expressCode}
                                            </td>
                                            <td className="px-3 py-3 tabular-nums">
                                                {o.expressPkgNum ? (
                                                    <span className="font-semibold text-[#168579]">
                                                        {o.expressPkgNum}
                                                    </span>
                                                ) : (
                                                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">
                                                        เพิ่มไว้ยังไม่ได้สร้างออเดอร์
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-3 py-3 text-right font-bold tabular-nums text-slate-900">
                                                ฿{formatBalance(o.userPayFee)}
                                            </td>
                                            <td className="px-3 py-3 text-center">
                                                <span
                                                    className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                                                        isPaid
                                                            ? 'bg-emerald-100 text-emerald-700'
                                                            : 'bg-amber-100 text-amber-700'
                                                    }`}
                                                >
                                                    {isPaid ? 'ชำระแล้ว' : 'รอชำระ'}
                                                </span>
                                            </td>
                                            <td className="px-3 py-3 text-center text-slate-600">
                                                {o.printStatus === 1 ? 'พิมพ์แล้ว' : 'ยังไม่พิมพ์'}
                                            </td>
                                            <td className="px-3 py-3 text-right tabular-nums text-slate-700">
                                                {o.weight}
                                            </td>
                                            <td className="px-3 py-3 text-center tabular-nums text-slate-700">
                                                {o.width}×{o.length}×{o.height}
                                            </td>
                                            <td className="px-3 py-3 tabular-nums text-slate-700">
                                                {o.recUserMobile}
                                            </td>
                                            <td className="px-3 py-3 font-medium text-slate-900">
                                                {o.recUserName}
                                            </td>
                                            <td className="max-w-[200px] truncate px-3 py-3 text-slate-500">
                                                {o.recAddress} {o.recDistrict} {o.recCity} {o.recProvince}{' '}
                                                {o.recPostCode}
                                            </td>
                                            <td className="px-3 py-3 text-right">
                                                <div className="flex flex-wrap justify-end gap-1.5">
                                                    {isPaid ? (
                                                        <>
                                                            <button
                                                                type="button"
                                                                disabled={
                                                                    !o.expressPkgNum ||
                                                                    printingAction === `label-${o.expressPkgNum}`
                                                                }
                                                                onClick={() =>
                                                                    void handlePrintLabelByPno(o.expressPkgNum)
                                                                }
                                                                className="rounded-lg bg-[#E5F3F0] px-2.5 py-1 font-semibold text-[#168579] hover:bg-[#168579] hover:text-white disabled:opacity-40"
                                                            >
                                                                พิมพ์ใบปะหน้า
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => setDetailOrder(o)}
                                                                className="rounded-lg border border-slate-200 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-100"
                                                            >
                                                                รายละเอียดออเดอร์
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => setRecallOrder(o)}
                                                                className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 font-semibold text-rose-700 hover:bg-rose-100"
                                                            >
                                                                เรียกคืนพัสดุ
                                                            </button>
                                                        </>
                                                    ) : (
                                                        <>
                                                            <button
                                                                type="button"
                                                                disabled={checkingOut}
                                                                onClick={() => void handleCheckout([orderId])}
                                                                className="rounded-lg bg-[#168579] px-2.5 py-1 font-semibold text-white hover:bg-[#126E65] disabled:opacity-50"
                                                            >
                                                                ชำระเงิน
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleEditOrder(o)}
                                                                className="rounded-lg border border-slate-200 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-100"
                                                            >
                                                                แก้ไขออเดอร์
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => void handleDeleteOrder(orderId)}
                                                                className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 font-semibold text-rose-700 hover:bg-rose-100"
                                                            >
                                                                ลบพัสดุ
                                                            </button>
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
                        {hasPaidOrders && (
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

                        {hasUnpaidOrders && (
                            <button
                                type="button"
                                disabled={checkingOut}
                                onClick={() => void handleCheckout()}
                                className="rounded-xl bg-[#168579] px-6 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-[#126E65] disabled:opacity-50"
                            >
                                {checkingOut ? 'กำลังชำระเงิน...' : 'ชำระเงิน'}
                            </button>
                        )}
                    </div>
                </div>
            </section>

            {/* Modals */}
            <BoxSizeModal
                open={boxModalOpen}
                onClose={() => setBoxModalOpen(false)}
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
        </div>
    )
}
