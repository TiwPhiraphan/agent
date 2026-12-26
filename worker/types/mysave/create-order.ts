export type MysaveEnvelope<T> = {
    code: number
    msg: string
    data: T
}

// GET /express_v2/user/cert/getUserCertList?mobile=...
export type UserCertItem = {
    id: string
    senderMobile: string
    senderEmail: string
    name: string
    certType: number
    certStatus: number
    certRemark: string
    idCardNum: string
    companyTaxCode: string | null
    birthday: string | null
}
export type UserCertListResult = MysaveEnvelope<UserCertItem[]>
export type UserCertResult = MysaveEnvelope<UserCertItem | null>

// POST /express_v2/agentUserAddress/v2/recv_send_address
export type AddressSearchPayload = {
    mobile: string
    pageIndex: number
    pageSize: number
    type: 0 | 1 // 0 = sender, 1 = receiver
}
export type AddressRecord = {
    id: string
    agentId: string
    name: string
    mobile: string
    province: string
    city: string
    district: string
    street: string
    adress: string
    email: string
    postcode: string
    areaCode: string
    remark: string
    type: number
    platform: string
}
export type AddressSearchResult = MysaveEnvelope<{
    records: AddressRecord[]
    total: number
    size: number
    current: number
    pages: number
}>

// GET /express_v2/regin/getReginListByKeyWords?searchKey=...
export type RegionItem = {
    id: string
    country: string
    province: string
    city: string
    district: string
    subDistrict: string
    destinationCode: string
    originCode: string
    zipCode: string
    provinceEn: string
    cityEn: string
    districtEn: string
}
export type RegionSearchResult = MysaveEnvelope<RegionItem[]>

// GET /express_v2/regin/getArticleCategory?country=TH&category=0
export type ArticleCategoryItem = {
    id: string
    category: number
    name: string
    code: string
    description: string
}
export type ArticleCategoryResult = MysaveEnvelope<ArticleCategoryItem[]>

// POST /express_v2/agentExpressSize/getList
export type ExpressSizeListPayload = {
    pageIndex: number
    pageSize: number
    total: number
    sizeDescribe: string
}
export type ExpressSizeItem = {
    id: string
    exhibitionSize: string
    actualSize: string
    actualWeight: string
    sizeDescribe: string
    remarks: string
}
export type ExpressSizeListResult = MysaveEnvelope<{
    records: ExpressSizeItem[]
    total: number
    size: number
    current: number
    pages: number
}>

// GET /express_v2/user/cert/getCodInfoByMobileAndExpressCode
export type CodInfoQuery = {
    mobile: string
    expressCode: string
    codAmount: number | string
    pkgLength: number | string
    pkgWidth: number | string
    pkgHeight: number | string
    pkgWeight: number | string
    destDistrict: string
    destCity: string
    destProvince: string
    destPostCode: string
}
export type CodInfoItem = {
    codAccountId: string
    codAccountType: number
    name: string
    mobile: string
    bankAccountNo: string
    id: string
    platformCodId: string
    isFlash: number
    certStatus: number
    signUrl: string
    transferDays: number | null
    signStatus: number
}
export type CodInfoResult = MysaveEnvelope<CodInfoItem[]>

// POST /express_v2/agentFreightDiscount/queryAgentFreightList
export type QueryFreightPayload = {
    srcUserName: string
    srcUserMobile: string
    srcAddress: string
    srcDistrict: string
    srcCity: string
    srcProvince: string
    srcAreaCode: string
    srcPostCode: string
    recUserName: string
    recUserMobile: string
    recAddress: string
    recDistrict: string
    recCity: string
    recProvince: string
    recAreaCode: string
    recPostCode: string
    weight: number
    width: number
    height: number
    length: number
    parcelType: number
    parcelCategory: number
    parcelDesc: string
    codAmount: number | string
    parcelPrice: number | string
    isSpeed?: boolean
}
export type InsuranceCompanyOption = {
    insuranceCompanyId: string
    insuranceCompanyName: string
    insuranceCompanyLogo: string
    sort: number
    insuranceServiceFee: number
    agentInsuranceServiceFee: number
    userInsuranceServiceFee: number
}
export type FreightOption = {
    expressId: string
    expressCode: string
    expressName: string
    canChoose: boolean
    parcelType: number
    expressLogo: string
    expressAddress: string | null
    expressAgreement: string | null
    expressTelephone: string | null
    routerId: string | null
    freightFee: number
    speedFee: number
    remoteServiceFee: number
    fuelFee: number
    codServiceFee: number
    codServiceTaxFee: number
    insuranceCompanyId: string | null
    insuranceCompanyName: string | null
    insuranceCompanyLogo: string | null
    insuranceFee: number
    insuranceTaxFee: number
    userFreightFee: number
    userSpeedFee: number
    userRemoteServiceFee: number
    userFuelFee: number
    userCodServiceFee: number
    userCodServiceTaxFee: number
    userInsuranceFee: number
    userInsuranceTaxFee: number
    agentDiscountPackId: string | null
    agentFreightFee: number
    agentSpeedFee: number
    agentRemoteServiceFee: number
    agentFuelFee: number
    agentCodServiceFee: number
    agentCodServiceTaxFee: number
    agentInsuranceFee: number
    agentInsuranceTaxFee: number
    efficiency: number | null
    insuranceCompanyList: InsuranceCompanyOption[] | null
    sort: number
    disableReason?: string | null
    shopPrice?: number | null
}
export type QueryFreightResult = MysaveEnvelope<FreightOption[]>

// CashCounter (Catcher)
export type AddCashCounterResult = MysaveEnvelope<{
    cashCounterId: string
    result: boolean
    counterNum: string
    agentId: string
    cashCounterListVO: {
        cashCounterId: string
        cashIndex: string
        payStatus: number
        counts: number
    }
}>

export type CashCounterListPayload = {
    reference: number
    cashCounterId: string
    payStatus: string | number
    pageIndex: number
    pageSize: number
}

export type CashCounterListRecord = {
    id: string
    counts: number | null
    cashAmount: number | null
    agentPayAmount: number | null
    counterType: number
    reference: number
    rebateAmount: number | null
    payStatus: number
    payTime: string | null
    createTime: string
    srcName: string
    srcPhone: string
    cashIndex: string
    senderName: string
    senderMobile: string
}

export type CashCounterListResult = MysaveEnvelope<{
    records: CashCounterListRecord[]
    total?: number
    size?: number
    current?: number
    pages?: number
}>

export type UpdateCounterSenderPayload = {
    cashCounterId: string
    senderName: string
    senderMobile: string
    senderAddress: string
    senderDistrict: string
    senderCity: string
    senderProvince: string
    senderPostCode: string
    senderAreaCode: string
    senderTaxNum: string
    senderCertType: number
    senderPct: string
}
export type UpdateCounterSenderResult = MysaveEnvelope<boolean>

export type ParcelItemInput = {
    name: string
    category: string
    amount: string | number
    size: string
    color: string
    weight: string | number
    count: string | number
}

export type SaveOrUpdatePkgPayload = {
    id?: string
    expressCode: string
    expressId?: string
    srcUserName: string
    srcUserMobile: string
    srcAddress: string
    srcDistrict: string
    srcCity: string
    srcProvince: string
    srcAreaCode: string
    srcPostCode: string
    idCardNum?: string
    recUserName: string
    recUserMobile: string
    recAddress: string
    recDistrict: string
    recCity: string
    recProvince: string
    recAreaCode: string
    recPostCode: string
    weight: number
    length: number
    width: number
    height: number
    fuelFee?: number
    parcelType: number
    parcelCategory: number
    parcelDesc: string
    codAmount: number | string
    parcelPrice: number | string
    isSpeed?: boolean
    codInfoId?: string
    codAccountId?: string
    insuranceCompanyId: string | number
    userFreightDiscountId: string
    batchNum: string
    prizeCode: string
    cashCounterId: string
    parcelItems: ParcelItemInput[]
    certificateImages: string[]
    type?: number
    reference?: number
    customerNo?: string
}
export type SaveOrUpdatePkgResult = MysaveEnvelope<boolean>

export type CashCounterEntity = {
    id: string
    agentId: string
    agentCode: string
    counterNum: string
    senderCertType: number
    senderName: string
    senderMobile: string
    senderAddress: string
    senderAreaCode: string
    senderDistrict: string
    senderCity: string
    senderProvince: string
    senderPostCode: string
    senderTaxNum: string
    expressCode: string
    payStatus: number
    payTime: string
    createTime: string
}

export type CashCounterOrderItem = {
    counterOrderId: string
    id: string
    cashCounterId: string
    parcelType: number
    userPayFee: number
    agentPayFee: number
    payStatus: number // 0 = unpaid/draft, 2 = paid
    cashCounterPayStatus: number
    printStatus: number
    expressCode: string
    expressName: string
    expressPkgNum: string
    srcUserName: string
    srcUserMobile: string
    srcAddress: string
    srcDistrict: string
    srcCity: string
    srcProvince: string
    srcAreaCode: string
    srcPostCode: string
    recUserName: string
    recUserMobile: string
    recAddress: string
    recDistrict: string
    recCity: string
    recProvince: string
    recAreaCode: string
    recPostCode: string
    weight: number
    length: number
    width: number
    height: number
    codAmount: number
    isSpeed: boolean
    isCare: boolean
    packageCategory: number
    packageCategoryName: string
    insuranceAmount: number
    insuranceCompanyId: string
    userFreightFee: number
    userCodServiceFee: number
    userCodServiceTaxFee: number
    userInsuranceFee: number
    userInsuranceTaxFee: number
    userRemoteServiceFee: number
    userFuelFee: number
    userSpeedFee: number
    agentFreightFee: number
    agentCodServiceFee: number
    agentCodServiceTaxFee: number
    agentInsuranceFee: number
    agentInsuranceTaxFee: number
    agentRemoteServiceFee: number
    agentFuelFee: number
    agentSpeedFee: number
    parcelDesc: string
    parcelItems: ParcelItemInput[]
    codInfoId: string
    codAccountId: string
    createTime: string
    shopPrice?: number | null
}

export type CashCounterOrderListResult = MysaveEnvelope<{
    agentCashCounterEntity: CashCounterEntity
    cashCounterOrderList: CashCounterOrderItem[]
}>

export type CounterDetailResult = MysaveEnvelope<{
    agentId: string
    cashCounterId: string
    cashNum: string
    cashIndex: string
    cashAmount: number
    rebateAmount: number
    agentPayAmount: number
    payStatus: number
    counts: number
    senderName: string
    senderMobile: string
    senderAddress: string
    senderAreaCode: string
    senderDistrict: string
    senderCity: string
    senderProvince: string
    senderPostCode: string
    senderTaxNum: string
    packageCounts: number
}>

export type QueryCounterPriceResult = MysaveEnvelope<{
    parcelNum: number | null
    userFreightFee: number | null
    userCodServiceFee: number | null
    userCodServiceTaxFee: number | null
    userInsuranceFee: number | null
    userInsuranceTaxFee: number | null
    userRemoteServiceFee: number | null
    userFuelFee: number | null
    userSpeedFee: number | null
    userTotalFee: number | null
    agentTotalFee: number | null
    rebateFee: number | null
    codAmount: number | null
    expressCodes: string[] | null
}>

export type DeleteCounterOrderPayload = {
    deleteOrderId: string[]
    cancelReason: string
}
export type DeleteCounterOrderResult = MysaveEnvelope<boolean>

export type CheckoutCounterPayload = {
    senderMobile: string
    senderName: string
    senderPct: string
    senderPostCode: string
    senderCertType: number
    senderAddress: string
    senderDistrict: string
    senderCity: string
    senderProvince: string
    senderAreaCode: string
    senderTaxNum: string
    cashCounterId: string
    senderEmail: string
    isEdit: boolean
    showSenderPhone: boolean
    showSenderTax: boolean
    showSenderAddress: boolean
    showPromotionText: number
    showPromotionLink: number
    showStoreTax: number
    showStoreName: number
    showStorePhone: number
    showStoreDistrict: number
    showStoreAddress: number
    promotionText: string
    promotionLink: string
    receiptSize: string
    agentId: string
    senderIdCardPic: string
    counterOrderIdList: string[]
    hasUserDiscount: number
    userCounterDiscountType: string
    userCounterDiscount: number
    agentReceiveFee: number
    agentChargeFee: number
    sendReceipt: boolean
    isNeedSplit: number
    userPayWay: number
}
export type CheckoutCounterResult = MysaveEnvelope<{
    result: boolean
    msg: string
    agentCashCounterId: string
    orderList: Array<{
        id: string
        expressCode: string
        expressPkgNum: string
        recUserName: string
        recUserMobile: string
        payStatus: number
        errorMsg: string
    }>
}>

export type PrintWayBillPayload = {
    cashCounterId: string
    counterOrderIdList: string[]
}
export type PrintUrlResult = MysaveEnvelope<{
    url: string
}>
