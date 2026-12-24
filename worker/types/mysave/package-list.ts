// POST: https://api.mysave.co/express_v2/pkgInfo/queryListWithoutNoPay

// const pkgStatus = {
// 	'0': 'รอจัดสรร',
// 	'1': 'เข้ารับแล้ว',
// 	'2': 'ระหว่างขนส่ง',
// 	'5': 'เซ็นรับแล้ว',
// 	'7': 'ตีกลับแล้ว',
// 	'8': 'ปิดงานผิดปกติ',
// 	'9': 'เรียกคืนแล้ว',
// 	'11': 'รอพิมพ์',
// 	'12': 'รับพัสดุแล้ว'
// }

export type Payload = {
    agentId: string,
    endTime: string, // format "2026-12-23 23:59:59"
    expressCode: string,
    pageIndex: number,
    interFlag: number,
    pageSize: number, // default 10 - 30, 50, 80, 100
    pkgStatus: string, // numstring
    expressPkgNum: string,
    senderPhone: string,
    senderName: string,
    receiverName: string,
    contactName: string,
    receiverPhone: string,
    isSender: string,
    payStatus: number, // 2
    startTime: string // format "2026-12-16 00:00:00"
}

interface ParcelData {
  records: ParcelRecord[];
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
}

interface ParcelRecord {
  id: string;
  batchNum: string;
  expressPkgNum: string;
  expressType: number;
  calculateRule: number;
  expressCode: string;
  expressName: string;
  agentId: string;
  agentCode: string;
  cooperatorId: string;
  agentDiscountPackId: string;
  currency: string;
  receiptCode: string;
  pkgPath: string;
  receiptPath: string;
  pkgStatus: number;
  payStatus: number;
  payTime: string;
  cancelTime: string;
  cancelBy: string;
  cancelFlag: number;
  cancelReason: string;
  delTime: string;
  delBy: string;
  delFlag: number;
  apiInfo: unknown | null;
  codInfoId: string;
  codAmount: string;
  parcelItems: unknown[] | null;
  userCodServiceFee: number;
  userCodServiceTaxFee: number;
  userRemoteServiceFee: number;
  userFuelFee: number;
  billFee: string;
  payFee: string;
  pkgCategory: number;
  pkgCategoryName: string;
  pkgDesc: string;
  pkgWeight: number;
  pkgHeight: number;
  pkgLenght: number;
  pkgWidth: number;
  pkgPrice: number;
  isInsured: number;
  insureAmount: string;
  actualSenderName: string;
  actualSenderPhone: string;
  actualSenderEmail: string;
  senderCountry: string;
  senderArea: string;
  senderProvince: string;
  senderCity: string;
  senderDistrict: string;
  senderStreet: string;
  senderAddress: string;
  senderName: string;
  senderPhone: string;
  senderPostcode: string;
  senderEmail: string;
  receiverCountry: string;
  receiverArea: string;
  receiverProvince: string;
  receiverCity: string;
  receiverDistrict: string;
  receiverStreet: string;
  receiverAddress: string;
  receiverName: string;
  receiverPhone: string;
  receiverPostcode: string;
  receiverEmail: string;
  routerId: string;
  pickTimesSlot: number;
  createTime: string;
  createUser: string;
  updateTime: string | null;
  updateUser: string | null;
  serviceTypeCode: string;
  userCode: string;
  turntablePrizeAmount: number | null;
  userReceiptFrightFee: number | null;
  userReceiptPayFee: number | null;
  turntablePrizeCode: string | null;
  userInsuranceServiceFee: string;
  userSppedServiceFee: string;
  referrer: number;
  pickupTime: string;
  deliveredTime: string;
  isRecommenderRebate: number;
  flashCodId: string;
  newFlashPkg: number;
  canCancel: boolean;
  carId: string;
  carRow: string;
  isSpeed: number;
  version: string;
  outTradeNo: string;
  sequence: string;
  expressChannelId: number;
  isReturn: number;
  userFreightDiscountId: string;
  insuranceCompanyId: string;
  errorMessage: string;
  codCounts: unknown | null;
  couponCode: string | null;
  userFreightFee: number | null;
  pkgInfoUpdateAddressId: string;
  shippingNumber: string;
  customerNo: string;
  rnpLimitCancel: boolean;
  channelExpressCode: string;
  sourceType: number;
  dynamicPrice: unknown | null;
}

export type Result = {
  code: number;
  msg: string;
  data: ParcelData;
}