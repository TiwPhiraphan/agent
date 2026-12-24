// POST: https://api.mysave.co/express_v2/agentBillRecharge/rechargeList

export type Payload = {
    pageIndex: number
    pageSize: number
}

export type Result = {
    code: number
    msg: string
    data: {
        records: {
            id: string
            billId: string
            agentId: string
            agentCode: string
            cooperatorId: string
            amount: string
            currency: string
            type: number
            remark: string
            refNo: string
            payStatus: number
            isPrint: number
            createTime: string
            createUser: string
            updateTime: string
            updateUser: string
            platform: number
            configId: string
            couponId: string
            couponPrice: number
            payAmount: number
            invoiceUrl: string
            invoiceNumber: string
        }[]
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
    }
}