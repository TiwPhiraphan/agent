// POST: https://api.mysave.co/express_v2/express/printPkgWayBill/V2

export type Payload = string[] // pkg -> carRow[]

export type Result = {
    code: number,
    msg: string,
    data: {
        url: string
    }
}