export type ShippingReportPeriod = 'day' | 'month'

export type ShippingReport = {
    period: ShippingReportPeriod
    startDate: string
    endDate: string
    summary: {
        parcels: number
        receipts: number
        revenue: number
        averageParcelsPerReceipt: number
    }
    previous: {
        parcels: number
        receipts: number
        revenue: number
    }
    comparison: {
        parcelsPercent: number | null
    }
    series: Array<{
        label: string
        parcels: number
    }>
    carrierSummary: Array<{
        carrier: 'FLASH' | 'KEX' | 'THAIPOST'
        quantity: number
    }>
    paymentMix: Array<{
        type: 'CASH' | 'PROMPTPAY' | 'SPLIT'
        receipts: number
        revenue: number
    }>
}

export type ShippingReportResult = {
    code: number
    msg: string
    data: {
        today: ShippingReport
        month: ShippingReport
    } | null
}
