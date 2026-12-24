// POST: https://api.mysave.co/express_v2/pkgInfo/queryDayAnalysisList

export type Payload = {
    agentId: string
    date: string // format "2026-12-24 13:41:55"
    pageIndex: number
    pageSize: number
}

export type Result = {
    code: number,
    msg: string,
    data: {
        id: null,
        expressCode: string,
        expressLogo: string,
        agentId: string,
        pkgCount: string,
        pkgPrintedCount: string,
        createDay: string,
        expressAgreement: string,
        expressTelephone: string,
        expressAddress: string,
        expressSign: string,
        pickUpAddress: string,
        isNotice: boolean
    }[]
}