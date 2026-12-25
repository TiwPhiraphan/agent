// Drop-Off Mysave Express v2 API types

export type DropOffOrder = {
    id: string
    agentId: string
    agentCode: string | null
    pno: string
    outTradeNo: string
    clientName: string
    dropOffPlatform: string
    srcName: string
    srcPhone: string
    srcProvince: string
    srcCity: string
    srcDistrict: string
    srcDetailAddress: string
    srcPostalCode: string
    dstName: string
    dstPhone: string | null
    dstProvince: string
    dstCity: string
    dstDistrict: string
    dstDetailAddress: string
    dstPostalCode: string
    sortCode: string
    dstStoreName: string
    sortingLineCode: string
    earlyFlightEnabled: number | null
    packEnabled: number | null
    upcountryCharge: number | null
    notice: string | null
    remark: string | null
    expressCategory: number | null
    codEnabled: number | null
    createTime: string | null
    createUser: string | null
    updateTime: string | null
    updateUser: string | null
    pkgStatus: number
    weight: string | number
    length: string | number
    width: string | number
    height: string | number
    photo: string
    expressCode: string
    pkgPath: string | null
    receiptNo: string | null
    photos?: string[]
    pickUpDate: string | null
    errorMessage: string | null
    sellerName?: string | null
    outboundedTime: string | null
    markParcelPrintCategory?: number
    extendData: string | null
    calcParcelRateDiffEnable?: boolean
}

// POST: https://api.mysave.co/express_v2/dropOff/flash/queryUnPickPkgList
export type QueryUnPickPkgListPayload = {
    pnos: string[]
    isPrint: boolean
    dropOffPlatform: string
    rebateMobile: string
    pageIndex: number
    pageSize: number
}

export type QueryUnPickPkgListResult = {
    code: number
    msg: string
    data: {
        orders: DropOffOrder[]
        notExistPnos: string[]
    } | null
}

// POST: https://api.mysave.co/express_v2/dropOff/flash/queryPrePickPkgList
export type QueryPrePickPkgListPayload = {
    pno: string
    pageIndex: number
    pageSize: number
}

export type QueryPrePickPkgListResult = {
    code: number
    msg: string
    data: DropOffOrder[] | null
}

// POST: https://api.mysave.co/express_v2/dropOff/flash/pickUpOrders
export type PickUpOrderItem = {
    id: string
    weight: string
    width: string
    length: string
    height: string
    photo: string
    isPrePickUp: boolean
    pickUpWay: number
}

export type PickUpOrdersPayload = PickUpOrderItem[]

export type PickUpOrdersResult = {
    code: number
    msg: string
    data: DropOffOrder[] | null
}

// POST: https://api.mysave.co/express_v2/dropOff/queryDropOffList
export type QueryDropOffListPayload = {
    agentId: string
    dropOffPlatform: string
    endTime: string
    expressCode: string
    pkgStatus: number
    pnos: string[]
    pageIndex: number
    pageSize: number
    srcName: string
    dstName: string
    startTime: string
}

export type QueryDropOffListResult = {
    code: number
    msg: string
    data: {
        records: DropOffOrder[]
        total: number
        size: number
        current: number
        orders: unknown[]
        optimizeCountSql: boolean
        hitCount: boolean
        countId: string | null
        maxLimit: number | null
        searchCount: boolean
        pages: number
    } | null
}

// POST: https://api.mysave.co/express_v2/dropOff/printDropOffOrder
export type PrintDropOffOrderPayload = {
    pkgIds: string[]
}

export type PrintDropOffOrderResult = {
    code: number
    msg: string
    data: string | null
}
