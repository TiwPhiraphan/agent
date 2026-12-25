import { Hono } from 'hono'
import postgres from 'postgres'
import withAuth from '../lib/withAuth'
import { type Environment } from '../types/bindings'
import type { ShippingReport } from '../types/shipping-report'

type ShippingReportRow = {
    today: ShippingReport
    yesterday: ShippingReport
    month: ShippingReport
}

function sanitizeDbError(error: unknown): string {
    const detail = error instanceof Error ? error.message : 'Unknown database error'
    return detail
        .replace(/postgres(?:ql)?:\/\/\S+/gi, 'postgres://[redacted]')
        .slice(0, 400)
}

async function queryShippingReport(
    connectionString: string,
    useSsl: boolean,
): Promise<ShippingReportRow | undefined> {
    const sql = postgres(connectionString, {
        ...(useSsl ? { ssl: 'require' as const } : {}),
        max: 1,
        fetch_types: false,
        connect_timeout: 5,
        idle_timeout: 5,
    })

    try {
        const [row] = await sql<ShippingReportRow[]>`
            SELECT
                get_shipping_report(
                    'day',
                    (NOW() AT TIME ZONE 'Asia/Bangkok')::date
                ) AS today,
                get_shipping_report(
                    'day',
                    ((NOW() AT TIME ZONE 'Asia/Bangkok')::date - 1)
                ) AS yesterday,
                get_shipping_report(
                    'month',
                    (NOW() AT TIME ZONE 'Asia/Bangkok')::date
                ) AS month
        `
        return row
    } finally {
        try {
            await sql.end({ timeout: 2 })
        } catch (error) {
            console.error(
                'PostgreSQL connection cleanup failed:',
                error instanceof Error ? error.name : 'Unknown error',
            )
        }
    }
}

const reports = new Hono<Environment>()

reports.use('*', withAuth)

reports.get('/shipping', async (ctx) => {
    const hyperdriveUrl = ctx.env.HYPERDRIVE?.connectionString
    const directUrl = ctx.env.POSTGRES_URL

    if (!hyperdriveUrl && !directUrl) {
        return ctx.json(
            {
                code: 503,
                msg: 'ยังไม่ได้ตั้งค่า POSTGRES_URL สำหรับอ่านรายงาน',
                data: null,
            },
            503,
        )
    }

    const targets: Array<{ label: string; connectionString: string; useSsl: boolean }> = []
    if (hyperdriveUrl) {
        targets.push({ label: 'HYPERDRIVE', connectionString: hyperdriveUrl, useSsl: false })
    }
    if (directUrl && directUrl !== hyperdriveUrl) {
        targets.push({ label: 'POSTGRES_URL', connectionString: directUrl, useSsl: true })
    }

    let row: ShippingReportRow | undefined
    let lastError: unknown = null

    for (const target of targets) {
        try {
            row = await queryShippingReport(target.connectionString, target.useSsl)
            lastError = null
            break
        } catch (error) {
            lastError = error
            console.error(
                `PostgreSQL shipping report query failed (${target.label}):`,
                sanitizeDbError(error),
            )
        }
    }

    if (lastError) {
        return ctx.json(
            { code: 502, msg: 'เชื่อมต่อฐานข้อมูลเพื่ออ่านรายงานไม่สำเร็จ', data: null },
            502,
        )
    }

    if (!row?.today || !row.month) {
        console.error('PostgreSQL shipping report function returned no data')
        return ctx.json(
            { code: 502, msg: 'ฐานข้อมูลไม่ส่งข้อมูลรายงานกลับมา', data: null },
            502,
        )
    }

    const yesterdayParcels = row.yesterday?.summary?.parcels ?? row.today.previous.parcels
    const todayWithFullYesterday: ShippingReport = {
        ...row.today,
        previous: {
            parcels: yesterdayParcels,
            receipts: row.yesterday?.summary?.receipts ?? row.today.previous.receipts,
            revenue: row.yesterday?.summary?.revenue ?? row.today.previous.revenue,
        },
        comparison: {
            parcelsPercent:
                yesterdayParcels === 0
                    ? null
                    : Math.round(
                          ((row.today.summary.parcels - yesterdayParcels) / yesterdayParcels) * 1000,
                      ) / 10,
        },
    }

    return ctx.json({
        code: 200,
        msg: 'โหลดรายงานสำเร็จ',
        data: { today: todayWithFullYesterday, month: row.month },
    })
})

export default reports
