// GET: https://api.mysave.co/express_v2/agentBillRecharge/recharge?amount=1000&remark=&couponId=
// response type ArrayBuffer

export type Payload = {
    amount: number
    remark: string
    couponId: string
}
