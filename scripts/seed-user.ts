import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { hashPassword } from '../worker/lib/password'

const D1_DATABASE_ID = '897cdbb3-bcec-4492-a097-76c679aa691a'

function parseArgs(argv: string[]): { username?: string; password?: string } {
    let username: string | undefined
    let password: string | undefined
    for (let i = 0; i < argv.length; i++) {
        if (argv[i] === '--username' && argv[i + 1]) {
            username = argv[++i]
        } else if (argv[i] === '--password' && argv[i + 1]) {
            password = argv[++i]
        }
    }
    return { username, password }
}

function loadDevVars(): Record<string, string> {
    const devVarsPath = resolve(process.cwd(), '.dev.vars')
    if (!existsSync(devVarsPath)) return {}
    const content = readFileSync(devVarsPath, 'utf8')
    const vars: Record<string, string> = {}
    for (const rawLine of content.split(/\r?\n/)) {
        const line = rawLine.trim()
        if (!line || line.startsWith('#')) continue
        const eqIdx = line.indexOf('=')
        if (eqIdx <= 0) continue
        const key = line.slice(0, eqIdx).trim()
        let val = line.slice(eqIdx + 1).trim()
        if (
            (val.startsWith('"') && val.endsWith('"')) ||
            (val.startsWith("'") && val.endsWith("'"))
        ) {
            val = val.slice(1, -1)
        }
        vars[key] = val
    }
    return vars
}

async function main() {
    const args = parseArgs(process.argv.slice(2))
    const devVars = loadDevVars()

    const username = (args.username ?? process.env.ADMIN_USERNAME ?? devVars.ADMIN_USERNAME ?? '').trim()
    const password = args.password ?? process.env.ADMIN_PASSWORD ?? devVars.ADMIN_PASSWORD ?? ''

    if (!username || !password) {
        console.error(
            'Usage: bun run scripts/seed-user.ts --username <username> --password <password>',
        )
        process.exit(1)
    }

    const passwordHash = await hashPassword(password)
    const now = String(Date.now())
    const sql =
        'INSERT INTO users (username, password_hash, is_active, created_at, updated_at) ' +
        'VALUES (?1, ?2, 1, ?3, ?3) ' +
        'ON CONFLICT(username) DO UPDATE SET ' +
        'password_hash = excluded.password_hash, is_active = 1, updated_at = excluded.updated_at'

    const body = JSON.stringify({
        sql,
        params: [username, passwordHash, now],
    })

    const proc = Bun.spawnSync(
        ['bunx', 'cf', 'd1', 'query', D1_DATABASE_ID, '--body', body],
        {
            stdout: 'pipe',
            stderr: 'pipe',
        },
    )

    if (proc.exitCode !== 0) {
        console.error('Failed to seed user into D1:', proc.stderr.toString())
        process.exit(proc.exitCode ?? 1)
    }

    console.log(`Seeded user "${username}" into D1 (${D1_DATABASE_ID}) with PBKDF2-SHA256 hash.`)
}

main()
