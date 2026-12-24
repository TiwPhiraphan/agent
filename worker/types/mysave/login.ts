// POST: https://api.mysave.co/express_v2/agent/login

export type Payload = {
    mobile: string
    email: string
    password: string
    agentType: number
}

export type Result = {
    code: number
    msg: string
    data: {
        token: string
        loginUser: {
            id: string
            userName: string
            nickName: string
            userCode: string
            mobile: string
            postCode: string
            email: string
            imageUrl: string
            agentId: string
            cooperatorId: string
            regin: string
            discountPackId: string
            status: number
            agentType: number
            country: string
            deductionRule: number
            cooperatorImg: string
            userType: number
            agentCode: string
            inviteCode: string | null
            agentLevel: number | null
            recommenderId: string
            rebateStatus: number
            level: number
            options: Record<string, string>
        }
    }
}