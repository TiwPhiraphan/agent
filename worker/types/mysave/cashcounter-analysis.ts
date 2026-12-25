export type PkgAnalysisItem = {
    agentId: string | null
    rebateFee: number
    totalPkg: number
    renateTime: number
    pkgStatusNum: number
}

export type ColumnarItem = {
    expressCode: string
    totalPkgNum: number
    expressName: string
}

export type CashcounterAnalysisData = {
    monthRebateFee: number
    monthShopIncome: number
    monthTotalPkg: number
    pkgAnalysisVO: PkgAnalysisItem[]
    monthTotalShop: number | null
    shopAnalysisVO: unknown | null
    todayTotalPkg: number
    todayTotalStatusNum: number
    todayTotalOtherStatusNum: number
    columnarVO: ColumnarItem[]
}

export type Result = {
    code: number
    msg: string
    data: CashcounterAnalysisData | null
}
