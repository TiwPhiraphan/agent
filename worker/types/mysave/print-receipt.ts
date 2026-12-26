// POST: https://api.mysave.co/express_v2/cashcounter/printReceipt

export type Payload = {
    cashCounterId: string // pkg -> batchNum
    counterOrderIdList?: string[]
}

export type Result = {
    code: number,
    msg: string,
    data: {
        url: string
    }
}