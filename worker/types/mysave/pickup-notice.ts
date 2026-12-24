// POST: https://api.mysave.co/express_v2/express/noticeCourierV2

export type Payload = {
    estimateParcelNumber: string, // strnum query with pkgStatus: "12"
    expressCode: "FLASH",
    remark: "เข้ารับวันนี้ ~ 16:30-17:00 น.",
    srcCityName: "เมืองมหาสารคาม",
    srcDetailAddress: "69/8 ตลาดมาลินพลาซ่า",
    srcDistrictName: "ตลาด",
    srcName: "พีระพันธุ์ ตะนัน",
    srcPhone: "0973098549",
    srcPostalCode: "44000",
    pno: "",
    srcProvinceName: "มหาสารคาม",
    pickupStaffInfoId: "2046266",
    estimateTime: ""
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