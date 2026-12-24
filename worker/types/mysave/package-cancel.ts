// POST: https://api.mysave.co/express_v2/express/cancelExpressPkg

export const PACKAGE_CANCEL_REASONS = [
    'ผู้ส่งเปลี่ยนใจไม่ส่งสินค้า',
    'กรอกข้อมูลผิด',
    'ผู้ส่งขอเลื่อนเวลาจัดส่ง',
    'ไม่พอใจค่าขนส่ง',
    'ผู้ส่งเปลี่ยนใจเลือกใช้ขนส่งอื่น',
    'รอขนส่งเข้ารับนานเกินไป',
    'พนักงานปฏิเสธรับพัสดุเนื่องจากเป็นสินค้าอันตรายต้องห้าม',
    'พนักงานปฏิเสธรับพัสดุเนื่องจากเป็นสินค้าเกินขนาด',
    'ระบบมีปัญหา',
    'อื่นๆ',
] as const

export type CancelReason = (typeof PACKAGE_CANCEL_REASONS)[number]

export type Payload = {
    pkgId: string
    cancelReason: CancelReason
}

export type Result = {
    code: number;
    msg: string;
    data: {
        operateFalg: boolean;
        operateErrorDesc: string;
        pkgId: string;
        payFee: number | null;
        balance: number | null;
        expressPkgNum: string;
        needFinishCar: boolean;
        apiInfo: unknown | null;
        expressCode: string | null;
        orderType: number | null;
    };
}
