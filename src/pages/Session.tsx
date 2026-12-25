import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import session from '../../lib/session'

type MysaveTokenData = {
    token: string
    agentId: string
    updatedAt: number
}

type MysaveTokenResponse = {
    code: number
    msg: string
    data: MysaveTokenData | null
}

type CheckTokenResponse = {
    code: number
    msg: string
    data: {
        valid: boolean
        refreshed: boolean
    } | null
}

function formatUpdatedAt(timestamp: number): string {
    if (!timestamp) return '-'
    return new Intl.DateTimeFormat('th-TH', {
        dateStyle: 'medium',
        timeStyle: 'medium',
        timeZone: 'Asia/Bangkok',
    }).format(new Date(timestamp))
}

function maskToken(token: string): string {
    if (token.length <= 16) return '•'.repeat(token.length)
    return `${token.slice(0, 10)}${'•'.repeat(16)}${token.slice(-8)}`
}

async function requestMysaveToken(): Promise<
    | { ok: true; data: MysaveTokenData }
    | { ok: false; unauthorized: boolean; message: string }
> {
    const client = new session.init()
    const result = await client.fetch<undefined, MysaveTokenResponse>(
        'GET',
        '/api/auth/mysave-token',
    )
    if (result.code === 401 || result.code === 403) {
        return { ok: false, unauthorized: true, message: '' }
    }
    if (result.code !== 200 || !result.data) {
        return {
            ok: false,
            unauthorized: false,
            message: result.msg || 'ไม่สามารถโหลด Mysave token ได้',
        }
    }
    return { ok: true, data: result.data }
}

export default function SessionPage() {
    const navigate = useNavigate()
    const [tokenData, setTokenData] = useState<MysaveTokenData | null>(null)
    const [loading, setLoading] = useState(true)
    const [checking, setChecking] = useState(false)
    const [showToken, setShowToken] = useState(false)
    const [copied, setCopied] = useState(false)
    const [statusMessage, setStatusMessage] = useState<string | null>(null)
    const [errorMessage, setErrorMessage] = useState<string | null>(null)

    const applyTokenResult = useCallback(
        (res: Awaited<ReturnType<typeof requestMysaveToken>>) => {
            if (res.ok === false) {
                if (res.unauthorized) {
                    navigate('/login', { replace: true })
                    return
                }
                setErrorMessage(res.message)
                return
            }
            setErrorMessage(null)
            setTokenData(res.data)
        },
        [navigate],
    )

    useEffect(() => {
        let active = true
        void requestMysaveToken().then((res) => {
            if (!active) return
            applyTokenResult(res)
            setLoading(false)
        })
        return () => {
            active = false
        }
    }, [applyTokenResult])

    async function handleCopy() {
        if (!tokenData?.token) return
        try {
            await navigator.clipboard.writeText(tokenData.token)
            setCopied(true)
            setTimeout(() => setCopied(false), 2000)
        } catch {
            setErrorMessage('ไม่สามารถคัดลอกอัตโนมัติได้ กรุณาคัดลอกจากช่องข้อความโดยตรง')
        }
    }

    async function handleVerifyAndRefresh() {
        if (checking) return
        setChecking(true)
        setErrorMessage(null)
        setStatusMessage(null)
        try {
            const client = new session.init()
            const result = await client.fetch<undefined, CheckTokenResponse>(
                'POST',
                '/api/auth/check-token',
            )
            if (result.code === 401 || result.code === 403) {
                navigate('/login', { replace: true })
                return
            }
            if (result.code !== 200 || !result.data) {
                setErrorMessage(result.msg || 'ตรวจสอบสถานะ token ไม่สำเร็จ')
                return
            }
            const fresh = await requestMysaveToken()
            applyTokenResult(fresh)
            setStatusMessage(
                result.data.refreshed
                    ? 'ตรวจพบว่า token เดิมถูก overwrite จึงขอ token ใหม่และอัปเดตลงฐานข้อมูลแล้ว'
                    : 'Token ปัจจุบันยังใช้งานได้กับระบบหลัก Mysave',
            )
        } finally {
            setChecking(false)
        }
    }

    return (
        <div className="mx-auto max-w-3xl space-y-5">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <h2 className="text-lg font-bold text-slate-900">Mysave Session Token</h2>
                        <p className="mt-1 text-sm text-slate-500">
                            คัดลอก token ปัจจุบันจากฐานข้อมูลเพื่อนำไปใช้งานต่อในระบบหลัก Mysave
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => void handleVerifyAndRefresh()}
                        disabled={loading || checking}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                        {checking && (
                            <span className="size-4 animate-spin rounded-full border-2 border-slate-400/30 border-t-slate-700" />
                        )}
                        <span>{checking ? 'กำลังตรวจสอบ...' : 'ตรวจสอบ / รีเฟรช Token'}</span>
                    </button>
                </div>

                {errorMessage && (
                    <div
                        role="alert"
                        className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
                    >
                        {errorMessage}
                    </div>
                )}

                {statusMessage && (
                    <div
                        role="status"
                        className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
                    >
                        {statusMessage}
                    </div>
                )}

                <div className="mt-5 space-y-4">
                    <div>
                        <div className="mb-2 flex items-center justify-between gap-2">
                            <label
                                htmlFor="mysave-token-value"
                                className="text-xs font-semibold uppercase tracking-wider text-slate-500"
                            >
                                Active Token
                            </label>
                            <button
                                type="button"
                                onClick={() => setShowToken((prev) => !prev)}
                                disabled={loading || !tokenData}
                                className="cursor-pointer text-xs font-medium text-brand-600 hover:text-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {showToken ? 'ซ่อน Token' : 'แสดง Token'}
                            </button>
                        </div>

                        {loading ? (
                            <div role="status" aria-label="กำลังโหลด token" className="flex flex-col gap-2.5 sm:flex-row">
                                <span className="block h-10.5 w-full rounded-xl bg-slate-100 motion-safe:animate-pulse motion-reduce:animate-none" />
                                <span className="block h-10.5 w-full shrink-0 rounded-xl bg-slate-200 motion-safe:animate-pulse motion-reduce:animate-none sm:w-32" />
                            </div>
                        ) : (
                            <div className="flex flex-col gap-2.5 sm:flex-row">
                                <input
                                    id="mysave-token-value"
                                    type="text"
                                    readOnly
                                    value={
                                        tokenData
                                            ? showToken
                                                ? tokenData.token
                                                : maskToken(tokenData.token)
                                            : ''
                                    }
                                    onFocus={(e) => e.currentTarget.select()}
                                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 font-mono text-sm text-slate-800 outline-none focus:border-brand-500 focus:bg-white"
                                />
                                <button
                                    type="button"
                                    onClick={() => void handleCopy()}
                                    disabled={!tokenData?.token}
                                    className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                    {copied ? 'คัดลอกแล้ว' : 'คัดลอก Token'}
                                </button>
                            </div>
                        )}
                    </div>

                    <dl className="grid grid-cols-1 gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-4 text-sm sm:grid-cols-2">
                        <div>
                            <dt className="text-xs font-medium text-slate-500">Agent ID</dt>
                            <dd className="mt-0.5 font-mono text-slate-800">
                                {loading ? (
                                    <span className="inline-block h-5 w-36 align-middle rounded bg-slate-200 motion-safe:animate-pulse motion-reduce:animate-none" />
                                ) : (
                                    tokenData?.agentId || '-'
                                )}
                            </dd>
                        </div>
                        <div>
                            <dt className="text-xs font-medium text-slate-500">อัปเดตล่าสุด</dt>
                            <dd className="mt-0.5 text-slate-800">
                                {loading ? (
                                    <span className="inline-block h-5 w-44 align-middle rounded bg-slate-200 motion-safe:animate-pulse motion-reduce:animate-none" />
                                ) : tokenData ? (
                                    formatUpdatedAt(tokenData.updatedAt)
                                ) : (
                                    '-'
                                )}
                            </dd>
                        </div>
                    </dl>
                </div>
            </section>
        </div>
    )
}
