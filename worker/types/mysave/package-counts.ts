export type ExpressSummaryCode = 'FLASH' | 'THAIPOST' | 'KERRY' | 'MYSAVEFRUIT'

export type Payload = {
    startTime: string
    endTime: string
    pkgStatus?: string
}

export type PackageCountsData = Record<ExpressSummaryCode, number>

export type Result = {
    code: number
    msg: string
    data: PackageCountsData
}
