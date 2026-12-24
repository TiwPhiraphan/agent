// GET: https://api.mysave.co/express_v2/agent/getAgentInfo

export type Result = {
    code: number
    msg: string
    data: {
        id: string
        userType: number
        agentCode: string
        agentName: string
        logoUrl: string | null
        parentId: string
        mobile: string
        country: string
        province: string
        city: string
        district: string
        address: string
        regin: string
        latitude: string
        longitude: string
        postCode: string
        status: number
        agentType: number
        auth: number
        balance: string
        coins: number
        starLevel: number
        deductionRule: number
        recommenderId: string
        recommendationCode: string
        rebateStatus: number
        level: number
        discountPackName: string
        joinDay: string
        discountStartTime: string
        discountExpiredTime: string
        options: Record<string, string>
        createBdId: string
        createBdName: string
        createBdMobile: string | null
        imageUrl: string
        email: string
        customerCode: string
        customerName: string
        addressUrl: string
        idCardPic: string
        nameAuth: number
        addressAuth: number
        shopPicUrl: string
        houseAddressPicUrl: string
        customerType: number
        noticeOptions: {
            expressCode: string
            logo: string
            noticeType: string
        }[]
        documentType: number
        signatureUrl: string
        cooperatorId: string
        cooperatorImg: string
        isForceSystem: number
        defaultSystem: string
        serviceType: string
        isVat: number
        commissionAccountType: number
        priceConfig: number
        bankHolder: string
        bankCode: string | null
        bankAccount: string | null
        bankName: string | null
        bankImgUrl: string
    }
}