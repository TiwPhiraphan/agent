// GET: https://api.mysave.co/express_v2/agentBillPkg/getByPkgNum?expressPkgNum=TH07069GKRYQ4S

export type Result = {
  code: number;
  msg: string;
  data: ParcelBillData;
}

interface ParcelBillData {
  id: string;
  pkgId: string;
  billId: string;
  expressPkgNum: string;
  payStatus: number;
  expressCode: string;
  batchNum: string;
  agentId: string;
  agentCode: string;
  userCode: string;
  cooperatorId: string;

  userPayFee: string;
  userFrightFee: string;
  userFrightDiscount: string;
  userFreightDiscountAmount: string;
  userCodFee: string;
  userCodFeeRate: string;
  userCodTaxRate: string;
  userCodServiceFee: string;
  userCodServiceTaxFee: string;
  userRemoteServiceFee: string;
  userFuelFee: string;
  userInsureFee: string;
  userSpeedFee: string;

  userReceiptFrightDiscountRate: number;
  userCounterDiscountAmount: number;
  userReceiptFrightDiscountAmount: number;
  userReceiptFrightDiscountFee: number;
  userReceiptPayFee: number;

  agentPayFee: string;
  agentFrightFee: string;
  agentFrightPayFee: string;
  agentFrightDiscount: string;
  agentCodFeeRate: string;
  agentCodServiceFee: string;
  agentCodTaxRate: string;
  agentCodServiceTaxFee: string;
  agnetRemoteServiceFee: string;
  agentFuelFee: string;
  agentInsureFee: string;
  agentSpeedFee: string;

  expressPkgWeight: number;
  expressPkgWidth: number;
  expressPkgHeight: number;
  expressPkgLength: number;

  expressPkgActualSenderName: string;
  expressPkgActualSenderPhone: string;

  currency: string;
  activityId: string;
  activityName: string;
  activityPrice: string;
  couponId: string;
  couponName: string;
  couponPrice: string;
  turntablePrizeId: string;
  turntablePrizeCode: string;
  turntablePrizeAmount: string;

  rebateFee: string;
  userInsuranceServiceFee: string;
  agentInsuranceServiceFee: string;
  userSppedServiceFee: string;
  agentSppedServiceFee: string;

  declarationValue: unknown | null;

  createTime: string;
  createUser: string;
  updateTime: string;
  updateUser: string;

  expressFreightFee: string;
  pickupServiceFee: string;
  expressCodRate: string;
  rebateDiscountRate: string;
  recommenderId: string;
  needInsuredBill: boolean;
  settlementBillId: string;
  expressFreightId: string;
  outTradeNo: string;

  counts: unknown | null;
  userCodTaxInclusiveFee: number;
  agentCodTaxInclusiveFee: number;
  agentPickUpServiceFee: number;

  certificateImages: unknown[];

  recUserCompany: string | null;
  recUserEmail: string | null;
  recAddress: string | null;
  recAddress1: string | null;
  recTaxId: string | null;

  srcUserCompany: string | null;
  srcUserEmail: string | null;
  srcAddress: string | null;
  srcTaxId: string | null;

  parcelItems: unknown[];

  innerExpressPkgNum: string | null;
  interExpressPkgNum: string | null;
  serviceType: string | null;
  receiverCountry: string | null;
  receiverArea: string | null;
  proofs: unknown | null;

  userDiscountedFreightServiceFee: number;
}