// POST: https://api.mysave.co/express_v2/express/noticeCourierV2

export type Payload = {
    estimateParcelNumber: string, // strnum query with pkgStatus: "12"
    expressCode: "FLASH",
    remark: string,
    srcCityName: string,
    srcDetailAddress: string,
    srcDistrictName: string,
    srcName: string,
    srcPhone: string,
    srcPostalCode: string,
    pno: string,
    srcProvinceName: string,
    pickupStaffInfoId: string,
    estimateTime: string
}

export type Result = {
    code: number;
    msg: string;
    data: {
        message: string;
        staffInfoPhone: string;
        staffInfoName: string;
        remark: {
            code: string;
            message: string;
        };
        pickupStaffInfoId: string;
        pickId: string;
        ticketId: string;
    }[];
};