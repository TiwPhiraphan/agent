// GET: https://api.mysave.co/express_v2/agentBillRecharge/gbpay/queryPaymentResult

export type Result = {
    code: number
    msg: string
    data: {
        refNo: string
        operationFlag?: boolean
        resultCode: "11" | "00"
        txn: {
            amount?: number
            resultCode: "11" | "00"
            status: "E" | "S"
        }
    }
}

// {
//     "code": 200,
//     "msg": "ดำเนินการสำเร็จ",
//     "data": {
//         "refNo": "290420767716642", ดูจาก list
//         "operationFlag": true,
//         "resultCode": "00",
//         "txn": {
//             "amount": 10.00,
//             "resultCode": "00",
//             "status": "S"
//         }
//     }
// }