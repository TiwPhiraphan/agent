-- Schema v2 for Supabase (PostgreSQL) - Malin Thaipost
-- Timezone: UTC with timestamptz, queried using Asia/Bangkok

-- 1. Cash Balance
CREATE TABLE IF NOT EXISTS cash_balance (
  id SMALLINT PRIMARY KEY,
  amount INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO cash_balance (id, amount)
VALUES (1, 0)
ON CONFLICT (id) DO NOTHING;

-- 2. Expenses (ค่าใช้จ่ายร้าน, ซื้อสต๊อกอุปกรณ์, จ่ายเคาน์เตอร์ไปรษณีย์, และรายการนอกร้าน)
CREATE TABLE IF NOT EXISTS expenses (
  id BIGSERIAL PRIMARY KEY,
  remark VARCHAR(90) NOT NULL,
  amount INTEGER NOT NULL,
  payment_type VARCHAR(10) NOT NULL CHECK (payment_type IN ('CASH', 'PROMPTPAY')),
  is_shop_expense BOOLEAN NOT NULL DEFAULT TRUE,
  category VARCHAR(20) NOT NULL DEFAULT 'OPERATING' CHECK (category IN ('OPERATING', 'INVENTORY', 'POST_SETTLEMENT')),
  reference_id BIGINT DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_expenses_date_id ON expenses (created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_expenses_cover ON expenses (created_at, payment_type, is_shop_expense, category, amount);

-- 3. Receipt (บิล)
CREATE TABLE IF NOT EXISTS receipt (
  id BIGSERIAL PRIMARY KEY,
  receipt_id VARCHAR(45) NOT NULL UNIQUE,
  task_id VARCHAR(30) DEFAULT NULL,
  sender_name VARCHAR(255) NOT NULL,
  sender_phone VARCHAR(15) NOT NULL,
  total_parcel SMALLINT NOT NULL DEFAULT 0,
  payment_type VARCHAR(10) NOT NULL CHECK (payment_type IN ('CASH', 'PROMPTPAY', 'SPLIT')),
  total_price INTEGER NOT NULL,
  cash_amount INTEGER DEFAULT NULL,
  transfer_amount INTEGER DEFAULT NULL,
  amount_received INTEGER DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE receipt ADD COLUMN IF NOT EXISTS task_id VARCHAR(30) DEFAULT NULL;
UPDATE receipt
SET task_id = SUBSTRING(receipt_id FROM '^CANE3518[0-9]{8}-[0-9]{4}-([0-9]{10,30})$')
WHERE task_id IS NULL
  AND receipt_id ~ '^CANE3518[0-9]{8}-[0-9]{4}-[0-9]{10,30}$';
CREATE UNIQUE INDEX IF NOT EXISTS idx_receipts_task_id ON receipt (task_id) WHERE task_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS receipt_daily_counters (
  receipt_date CHAR(8) PRIMARY KEY CHECK (receipt_date ~ '^[0-9]{8}$'),
  last_row_id INTEGER NOT NULL CHECK (last_row_id BETWEEN 1 AND 9999)
);

CREATE INDEX IF NOT EXISTS idx_receipts_created_at ON receipt (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_receipts_date_id ON receipt (created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_receipts_cover ON receipt (created_at, payment_type, total_price, total_parcel);

-- 4. Items (สินค้าในบิล พร้อมเลขพัสดุและต้นทุน snapshot)
CREATE TABLE IF NOT EXISTS items (
  id BIGSERIAL PRIMARY KEY,
  receipt_id VARCHAR(45) NOT NULL REFERENCES receipt(receipt_id) ON DELETE CASCADE,
  product_name VARCHAR(255) NOT NULL,
  product_type VARCHAR(10) NOT NULL CHECK (product_type IN ('SHIPPING', 'OTHER', 'DISCOUNT')),
  tracking_number VARCHAR(45) DEFAULT NULL,
  price INTEGER NOT NULL,
  quantity INTEGER NOT NULL,
  total_price INTEGER GENERATED ALWAYS AS (
    CASE WHEN product_type = 'DISCOUNT' THEN -(price * quantity) ELSE (price * quantity) END
  ) STORED,
  cost_price NUMERIC(10, 4) DEFAULT NULL,
  total_cost NUMERIC(12, 2) GENERATED ALWAYS AS (
    CASE WHEN cost_price IS NULL THEN NULL ELSE ROUND(cost_price * quantity, 2) END
  ) STORED,
  cost_source VARCHAR(20) DEFAULT NULL CHECK (cost_source IN ('MYSAVE', 'EMS_ESTIMATED', 'POST_SLIP', 'FIFO', 'CATALOG', 'MANUAL')),
  cost_synced_at TIMESTAMPTZ DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_items_receipt_id ON items (receipt_id);
CREATE INDEX IF NOT EXISTS idx_items_tracking_number ON items (tracking_number) WHERE tracking_number IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_items_cover ON items (created_at, total_price, total_cost);
CREATE INDEX IF NOT EXISTS idx_items_date_id ON items (created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_items_report ON items (product_type, created_at, product_name, quantity, total_price, total_cost);

-- 5. MySave Parcel Costs Cache (ข้อมูล billFee ล่าสุดจาก queryListWithoutNoPay)
CREATE TABLE IF NOT EXISTS mysave_parcel_costs (
  express_pkg_num VARCHAR(45) PRIMARY KEY,
  batch_num VARCHAR(45) DEFAULT NULL,
  express_code VARCHAR(30) DEFAULT NULL,
  bill_fee NUMERIC(10, 2) NOT NULL,
  pay_fee NUMERIC(10, 2) DEFAULT NULL,
  pkg_status SMALLINT DEFAULT NULL,
  cancel_flag SMALLINT NOT NULL DEFAULT 0,
  synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mysave_costs_synced_at ON mysave_parcel_costs (synced_at DESC);

-- 6. Supply Items (วัตถุดิบ/อุปกรณ์จริงในคลัง)
CREATE TABLE IF NOT EXISTS supply_items (
  id BIGSERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL UNIQUE,
  unit_label VARCHAR(20) NOT NULL DEFAULT 'ชิ้น',
  default_pack_size INTEGER NOT NULL DEFAULT 1 CHECK (default_pack_size >= 1),
  fallback_unit_cost NUMERIC(10, 4) NOT NULL DEFAULT 0 CHECK (fallback_unit_cost >= 0),
  stock_qty INTEGER NOT NULL DEFAULT 0,
  low_stock_threshold INTEGER NOT NULL DEFAULT 10,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Product Catalog (รายการขายหน้าร้าน ผูกกับ supply_items)
CREATE TABLE IF NOT EXISTS product_catalog (
  product_name VARCHAR(255) PRIMARY KEY,
  product_type VARCHAR(10) NOT NULL CHECK (product_type IN ('SHIPPING', 'OTHER', 'DISCOUNT')),
  sell_price INTEGER NOT NULL DEFAULT 0,
  supply_id BIGINT DEFAULT NULL REFERENCES supply_items(id) ON DELETE SET NULL,
  units_consumed INTEGER NOT NULL DEFAULT 1 CHECK (units_consumed >= 1),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_product_catalog_sort ON product_catalog (is_active, sort_order, product_name);

-- 8. Supply Purchases (หัวบิลสั่งซื้อ Shopee / ซัพพลายเออร์)
CREATE TABLE IF NOT EXISTS supply_purchases (
  id BIGSERIAL PRIMARY KEY,
  supplier VARCHAR(80) NOT NULL DEFAULT 'Shopee',
  order_ref VARCHAR(80) DEFAULT NULL,
  shipping_fee NUMERIC(10, 2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  total_paid NUMERIC(12, 2) NOT NULL,
  payment_type VARCHAR(10) NOT NULL DEFAULT 'NONE' CHECK (payment_type IN ('CASH', 'PROMPTPAY', 'NONE')),
  remark VARCHAR(255) DEFAULT NULL,
  purchased_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_supply_purchases_date ON supply_purchases (purchased_at DESC, id DESC);

-- 9. Supply Lots (ล็อตสต๊อก FIFO)
CREATE TABLE IF NOT EXISTS supply_lots (
  id BIGSERIAL PRIMARY KEY,
  supply_id BIGINT NOT NULL REFERENCES supply_items(id) ON DELETE CASCADE,
  purchase_id BIGINT DEFAULT NULL REFERENCES supply_purchases(id) ON DELETE SET NULL,
  initial_qty INTEGER NOT NULL CHECK (initial_qty >= 0),
  remaining_qty INTEGER NOT NULL CHECK (remaining_qty >= 0),
  unit_cost NUMERIC(10, 4) NOT NULL CHECK (unit_cost >= 0),
  purchased_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_supply_lots_fifo ON supply_lots (supply_id, purchased_at ASC, id ASC) WHERE remaining_qty > 0;

-- 10. Item Lot Allocations (บันทึกว่า item ไหนตัดจาก lot ไหน เพื่อคืนสต๊อกตอนยกเลิกบิลได้)
CREATE TABLE IF NOT EXISTS item_lot_allocations (
  id BIGSERIAL PRIMARY KEY,
  item_id BIGINT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  lot_id BIGINT NOT NULL REFERENCES supply_lots(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_cost NUMERIC(10, 4) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_item_lot_alloc_item_id ON item_lot_allocations (item_id);

-- 11. Supply Movements (ประวัติเข้า/ออก/เบิกใช้/ปรับยอด)
CREATE TABLE IF NOT EXISTS supply_movements (
  id BIGSERIAL PRIMARY KEY,
  supply_id BIGINT NOT NULL REFERENCES supply_items(id) ON DELETE CASCADE,
  kind VARCHAR(20) NOT NULL CHECK (kind IN ('PURCHASE', 'SALE', 'SALE_CANCEL', 'SHOP_USE', 'ADJUST')),
  delta_qty INTEGER NOT NULL,
  unit_cost NUMERIC(10, 4) DEFAULT NULL,
  reference_id VARCHAR(64) DEFAULT NULL,
  remark VARCHAR(255) DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_supply_movements_supply_date ON supply_movements (supply_id, created_at DESC, id DESC);

-- 12. Tracking Share
CREATE TABLE IF NOT EXISTS tracking_share (
  id BIGSERIAL PRIMARY KEY,
  hash VARCHAR(16) NOT NULL UNIQUE,
  receipt_id VARCHAR(45) DEFAULT NULL,
  sender_name VARCHAR(255) DEFAULT NULL,
  sender_phone VARCHAR(15) NOT NULL,
  tracking_numbers JSONB NOT NULL,
  cached_data JSONB DEFAULT NULL,
  cached_at TIMESTAMPTZ DEFAULT NULL,
  view_count INTEGER NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tracking_share_receipt_id ON tracking_share (receipt_id);
CREATE INDEX IF NOT EXISTS idx_tracking_share_phone ON tracking_share (sender_phone);
CREATE INDEX IF NOT EXISTS idx_tracking_share_expires_at ON tracking_share (expires_at);

-- 13. MySave Recharges (ประวัติการเติมเงินเข้ากระเป๋า MySave)
CREATE TABLE IF NOT EXISTS mysave_recharges (
  id BIGSERIAL PRIMARY KEY,
  amount INTEGER NOT NULL CHECK (amount > 0),
  funding_source VARCHAR(20) NOT NULL CHECK (funding_source IN ('OWNER_TRANSFER', 'SHOP_CASH', 'SHOP_PROMPTPAY')),
  remark VARCHAR(90) DEFAULT NULL,
  recorded_by VARCHAR(10) NOT NULL DEFAULT 'admin' CHECK (recorded_by IN ('admin', 'viewer')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mysave_recharges_date_id ON mysave_recharges (created_at DESC, id DESC);

-- 14. Shipping Report RPC (all dates are interpreted in Thailand time)
CREATE OR REPLACE FUNCTION get_shipping_report(p_period TEXT, p_date DATE)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_start_date DATE;
  v_end_date DATE;
  v_previous_start_date DATE;
  v_previous_end_date DATE;
  v_start TIMESTAMPTZ;
  v_end TIMESTAMPTZ;
  v_previous_start TIMESTAMPTZ;
  v_previous_end TIMESTAMPTZ;
  v_report_end TIMESTAMPTZ;
  v_previous_report_end TIMESTAMPTZ;
  v_series_end TIMESTAMPTZ;
  v_bucket_interval INTERVAL;
  v_parcels BIGINT;
  v_receipts BIGINT;
  v_revenue BIGINT;
  v_average NUMERIC;
  v_previous_parcels BIGINT;
  v_previous_receipts BIGINT;
  v_previous_revenue BIGINT;
  v_series JSONB;
  v_carrier_summary JSONB;
  v_payment_mix JSONB;
BEGIN
  IF p_period NOT IN ('day', 'month') THEN
    RAISE EXCEPTION 'Unsupported report period';
  END IF;

  IF p_period = 'day' THEN
    v_start_date := p_date;
    v_end_date := p_date + 1;
    v_previous_start_date := p_date - 1;
    v_previous_end_date := p_date;
    v_bucket_interval := INTERVAL '1 hour';
  ELSE
    v_start_date := DATE_TRUNC('month', p_date)::DATE;
    v_end_date := (v_start_date + INTERVAL '1 month')::DATE;
    v_previous_start_date := (v_start_date - INTERVAL '1 month')::DATE;
    v_previous_end_date := v_start_date;
    v_bucket_interval := INTERVAL '1 day';
  END IF;

  v_start := v_start_date::TIMESTAMP AT TIME ZONE 'Asia/Bangkok';
  v_end := v_end_date::TIMESTAMP AT TIME ZONE 'Asia/Bangkok';
  v_previous_start := v_previous_start_date::TIMESTAMP AT TIME ZONE 'Asia/Bangkok';
  v_previous_end := v_previous_end_date::TIMESTAMP AT TIME ZONE 'Asia/Bangkok';
  v_report_end := v_end;
  v_previous_report_end := v_previous_end;

  IF (
    p_period = 'day'
    AND p_date = (NOW() AT TIME ZONE 'Asia/Bangkok')::DATE
  ) OR (
    p_period = 'month'
    AND DATE_TRUNC('month', p_date)::DATE =
      DATE_TRUNC('month', NOW() AT TIME ZONE 'Asia/Bangkok')::DATE
  ) THEN
    v_report_end := LEAST(v_end, NOW());
    v_previous_report_end := LEAST(
      v_previous_end,
      v_previous_start + (v_report_end - v_start)
    );
  END IF;
  v_series_end := v_end - v_bucket_interval;
  IF v_report_end < v_end THEN
    IF p_period = 'day' THEN
      v_series_end := LEAST(
        v_series_end,
        DATE_TRUNC('hour', v_report_end AT TIME ZONE 'Asia/Bangkok') AT TIME ZONE 'Asia/Bangkok'
      );
    ELSE
      v_series_end := LEAST(
        v_series_end,
        DATE_TRUNC('day', v_report_end AT TIME ZONE 'Asia/Bangkok') AT TIME ZONE 'Asia/Bangkok'
      );
    END IF;
  END IF;

  SELECT
    COALESCE(SUM(total_parcel), 0),
    COUNT(*),
    COALESCE(SUM(total_price), 0),
    COALESCE(ROUND(AVG(total_parcel)::NUMERIC, 1), 0)
  INTO v_parcels, v_receipts, v_revenue, v_average
  FROM receipt
  WHERE created_at >= v_start AND created_at < v_report_end;

  SELECT
    COALESCE(SUM(total_parcel), 0),
    COUNT(*),
    COALESCE(SUM(total_price), 0)
  INTO v_previous_parcels, v_previous_receipts, v_previous_revenue
  FROM receipt
  WHERE created_at >= v_previous_start AND created_at < v_previous_report_end;

  SELECT COALESCE(
    JSONB_AGG(
      JSONB_BUILD_OBJECT(
        'label',
        CASE
          WHEN p_period = 'day' THEN TO_CHAR(bucket AT TIME ZONE 'Asia/Bangkok', 'HH24:00')
          ELSE TO_CHAR(bucket AT TIME ZONE 'Asia/Bangkok', 'DD')
        END,
        'parcels',
        COALESCE(bucket_totals.parcels, 0)
      )
      ORDER BY bucket
    ),
    '[]'::JSONB
  )
  INTO v_series
  FROM GENERATE_SERIES(v_start, v_series_end, v_bucket_interval) AS buckets(bucket)
  LEFT JOIN LATERAL (
    SELECT SUM(r.total_parcel) AS parcels
    FROM receipt r
    WHERE r.created_at >= buckets.bucket
      AND r.created_at < buckets.bucket + v_bucket_interval
  ) AS bucket_totals ON TRUE;

  SELECT COALESCE(
    JSONB_AGG(
      JSONB_BUILD_OBJECT('carrier', carriers.carrier, 'quantity', COALESCE(totals.quantity, 0))
      ORDER BY carriers.carrier
    ),
    '[]'::JSONB
  )
  INTO v_carrier_summary
  FROM (VALUES ('FLASH'), ('KEX'), ('THAIPOST')) AS carriers(carrier)
  LEFT JOIN (
    SELECT
      CASE
        WHEN UPPER(product_name) LIKE 'FLASH%' THEN 'FLASH'
        WHEN UPPER(product_name) LIKE 'KEX%'
          OR UPPER(product_name) LIKE 'KERRY%' THEN 'KEX'
        ELSE 'THAIPOST'
      END AS carrier,
      SUM(quantity) AS quantity
    FROM items
    WHERE product_type = 'SHIPPING'
      AND created_at >= v_start
      AND created_at < v_report_end
      AND (
        UPPER(product_name) LIKE 'FLASH%'
        OR UPPER(product_name) LIKE 'KEX%'
        OR UPPER(product_name) LIKE 'KERRY%'
        OR UPPER(product_name) LIKE 'THAIPOST%'
        OR product_name LIKE '%ไปรษณีย์%'
      )
    GROUP BY carrier
  ) AS totals ON totals.carrier = carriers.carrier;

  SELECT COALESCE(
    JSONB_AGG(
      JSONB_BUILD_OBJECT(
        'type', payment_type,
        'receipts', receipts,
        'revenue', revenue
      )
      ORDER BY payment_type
    ),
    '[]'::JSONB
  )
  INTO v_payment_mix
  FROM (
    SELECT payment_type, COUNT(*) AS receipts, SUM(total_price) AS revenue
    FROM receipt
    WHERE created_at >= v_start AND created_at < v_report_end
    GROUP BY payment_type
  ) AS payment_totals;

  RETURN JSONB_BUILD_OBJECT(
    'period', p_period,
    'startDate', v_start_date,
    'endDate', v_end_date - 1,
    'summary', JSONB_BUILD_OBJECT(
      'parcels', v_parcels,
      'receipts', v_receipts,
      'revenue', v_revenue,
      'averageParcelsPerReceipt', v_average
    ),
    'previous', JSONB_BUILD_OBJECT(
      'parcels', v_previous_parcels,
      'receipts', v_previous_receipts,
      'revenue', v_previous_revenue
    ),
    'comparison', JSONB_BUILD_OBJECT(
      'parcelsPercent',
      CASE
        WHEN v_previous_parcels = 0 THEN NULL
        ELSE ROUND(((v_parcels - v_previous_parcels)::NUMERIC / v_previous_parcels) * 100, 1)
      END
    ),
    'series', v_series,
    'carrierSummary', v_carrier_summary,
    'paymentMix', v_payment_mix
  );
END;
$$;

REVOKE ALL ON FUNCTION get_shipping_report(TEXT, DATE) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION get_shipping_report(TEXT, DATE) TO service_role;

-- Enable Realtime on receipt, expenses, cash_balance, items, supply_items, and mysave_recharges
ALTER TABLE receipt REPLICA IDENTITY FULL;
ALTER TABLE expenses REPLICA IDENTITY FULL;
ALTER TABLE cash_balance REPLICA IDENTITY FULL;
ALTER TABLE items REPLICA IDENTITY FULL;
ALTER TABLE supply_items REPLICA IDENTITY FULL;
ALTER TABLE mysave_recharges REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'receipt') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE receipt;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'expenses') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE expenses;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'cash_balance') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE cash_balance;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'items') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE items;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'supply_items') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE supply_items;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'mysave_recharges') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE mysave_recharges;
  END IF;
END $$;

-- Enable Row Level Security (server connects with privileged Postgres role; blocks direct anon Data API access)
ALTER TABLE cash_balance ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE receipt ENABLE ROW LEVEL SECURITY;
ALTER TABLE items ENABLE ROW LEVEL SECURITY;
ALTER TABLE mysave_parcel_costs ENABLE ROW LEVEL SECURITY;
ALTER TABLE supply_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE supply_purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE supply_lots ENABLE ROW LEVEL SECURITY;
ALTER TABLE item_lot_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE supply_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE tracking_share ENABLE ROW LEVEL SECURITY;
ALTER TABLE mysave_recharges ENABLE ROW LEVEL SECURITY;
