// POST: https://api.mysave.co/express_v2/pickupInformation/queryPickupAnalysis

export type Payload = {
    expressCode: string
    startTime: string // format "2026-12-22 00:00:00"
    endTime: string
    pageIndex: number
    pageSize: number
}

export type Result = {
    code: number;
    msg: string;
    data: {
        records: {
            pkgCount: string;
            pkgPrintedCount: string;
            pickupInformation: {
                id: string;
                expressCode: string;
                ticketPickupId: string;
                currentTicketPickupId: string;
                state: string;
                stateText: string;
                staffInfoId: string;
                staffInfoPhone: string;
                staffInfoName: string;
                cancelOperatorId: string;
                cancelReasonCode: string;
                storeName: string;
                pickTime: string;
                remark: string;
                agentId: string;
                srcProvinceName: string;
                srcCityName: string;
                srcDistrictName: string;
                srcDetailAddress: string;
                estimateParcelNumber: string;
                status: number;
                timeoutAtText: string;
                ticketMessage: string;
                upCountryNote: string;
                srcName: string;
                srcPostCode: string;
                cancelReasonText: string;
                srcPhone: string;
                createTime: string;
                createUser: string | null;
                updateTime: string;
                updateUser: string | null;
                pickupStaffInfoId: string;
                expressChannelId: number;
                type: number;
                estimateTime: string;
            };
            expressCode: string;
            expressName: string;
            excelUrl: string[];
            expressPkgNumList: string[];
        }[];
        total: number;
        size: number;
        current: number;
        orders: unknown[];
        optimizeCountSql: boolean;
        hitCount: boolean;
        countId: string | null;
        maxLimit: number | null;
        searchCount: boolean;
        pages: number;
    };
};