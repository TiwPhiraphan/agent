import { Hono } from 'hono'
import postgres from 'postgres'
import withAuth from '../lib/withAuth'
import { type Environment } from '../types/bindings'
import type { ShippingReport } from '../types/shipping-report'

const reports = new Hono<Environment>()

reports.use('*', withAuth)

reports.get('/shipping', async (ctx) => {
    const hyperdrive = ctx.env.HYPERDRIVE
    const connectionString = hyperdrive?.connectionString || ctx.env.POSTGRES_URL
    if (!connectionString) {
        return ctx.json(
            {
                code: 503,
                msg: 'ยังไม่ได้ตั้งค่า POSTGRES_URL สำหรับอ่านรายงาน',
                data: null,
            },
            503,
        )
    }

    let sql: ReturnType<typeof postgres> | undefined

    try {
        sql = postgres(connectionString, {
            ...(hyperdrive ? {} : { ssl: 'require' as const }),
            max: 1,
            fetch_types: false,
            connect_timeout: 10,
            idle_timeout: 5,
        })

        const [row] = await sql<{ today: ShippingReport; month: ShippingReport }[]>`
            SELECT
                get_shipping_report(
                    'day',
                    (NOW() AT TIME ZONE 'Asia/Bangkok')::date
                ) AS today,
                get_shipping_report(
                    'month',
                    (NOW() AT TIME ZONE 'Asia/Bangkok')::date
                ) AS month
        `

        if (!row?.today || !row.month) {
            console.error('PostgreSQL shipping report function returned no data')
            return ctx.json(
                { code: 502, msg: 'ฐานข้อมูลไม่ส่งข้อมูลรายงานกลับมา', data: null },
                502,
            )
        }

        return ctx.json({
            code: 200,
            msg: 'โหลดรายงานสำเร็จ',
            data: { today: row.today, month: row.month },
        })
    } catch (error) {
        const detail =
            error instanceof Error ? error.message : 'Unknown database error'
        console.error(
            'PostgreSQL shipping report query failed:',
            detail
                .replace(/postgres(?:ql)?:\/\/\S+/gi, 'postgres://[redacted]')
                .slice(0, 400),
        )
        return ctx.json(
            { code: 502, msg: 'เชื่อมต่อฐานข้อมูลเพื่ออ่านรายงานไม่สำเร็จ', data: null },
            502,
        )
    } finally {
        if (sql) {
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
})

export default reports
