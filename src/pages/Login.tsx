import { useState, type SubmitEvent } from 'react'
import { useNavigate } from 'react-router'
import session from '../../lib/session'
import mobileLoginSvg from '../assets/mobile-login.svg'

type LoginRequest = {
    username: string
    password: string
}

type LoginResponse = {
    code: number
    msg: string
    data: boolean
}

function EyeIcon({ open }: { open: boolean }) {
    if (open) {
        return (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-5">
                <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M2.25 12s3.75-6.75 9.75-6.75S21.75 12 21.75 12s-3.75 6.75-9.75 6.75S2.25 12 2.25 12Z"
                />
                <circle cx="12" cy="12" r="3" />
            </svg>
        )
    }
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-5">
            <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M3 3l18 18M10.58 10.58a2.99 2.99 0 0 0 4.24 4.24M9.88 5.09A9.77 9.77 0 0 1 12 4.88c6 0 9.75 7.12 9.75 7.12a16.8 16.8 0 0 1-3.11 4.18M6.61 6.61A16.53 16.53 0 0 0 2.25 12s3.75 6.75 9.75 6.75c1.56 0 3.01-.36 4.3-.97"
            />
        </svg>
    )
}

export default function LoginPage() {
    const navigate = useNavigate()
    const [username, setUsername] = useState('')
    const [password, setPassword] = useState('')
    const [showPassword, setShowPassword] = useState(false)
    const [submitting, setSubmitting] = useState(false)
    const [errorMsg, setErrorMsg] = useState<string | null>(null)

    async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault()
        if (submitting) return
        const trimmedUsername = username.trim()
        if (!trimmedUsername || !password) {
            setErrorMsg('Please enter both username and password.')
            return
        }
        setErrorMsg(null)
        setSubmitting(true)
        try {
            const client = new session.init()
            const result = await client.fetch<LoginRequest, LoginResponse>(
                'POST',
                '/api/auth/login',
                {
                    username: trimmedUsername,
                    password,
                },
            )
            if (result.code !== 200 || !result.data) {
                setErrorMsg(result.msg || 'Sign in failed. Please try again.')
                return
            }
            navigate('/', { replace: true })
        } finally {
            setSubmitting(false)
        }
    }

    return (
        <main className="flex min-h-dvh w-full items-stretch justify-center bg-linear-135 from-canvas-start via-canvas-mid via-48% to-canvas-end md:h-dvh md:items-center md:overflow-hidden md:p-6 lg:p-8">
            <div className="flex w-full flex-col md:max-h-full md:max-w-250 md:rounded-[34px] md:bg-white/45 md:p-2.5 md:shadow-glass md:ring-1 md:ring-white/75 md:backdrop-blur-md">
                <section className="flex flex-1 flex-col overflow-hidden bg-white md:grid md:h-[min(560px,calc(100dvh-4rem))] md:flex-none md:grid-cols-12 md:rounded-[26px]">
                    <aside
                        aria-hidden="true"
                        className="relative h-52 w-full shrink-0 sm:h-60 md:order-2 md:col-span-6 md:h-full lg:col-span-7"
                    >
                        <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-radial-[at_38%_38%] from-brand-400 via-brand-600 via-55% to-brand-800 px-6 pt-5 pb-9 md:rounded-l-[280px] md:p-10 lg:rounded-l-[340px] lg:p-12">
                            <div className="pointer-events-none absolute size-52 rounded-full bg-white/30 blur-3xl md:size-80" />
                            <img
                                src={mobileLoginSvg}
                                alt=""
                                className="relative z-10 h-full w-auto max-w-[85%] select-none object-contain drop-shadow-[0_12px_24px_rgba(15,23,42,0.2)] md:max-h-85 md:max-w-full"
                            />
                        </div>
                    </aside>
                    <div className="relative z-10 -mt-7 flex flex-1 flex-col justify-center rounded-t-[28px] bg-white px-6 py-7 shadow-sheet sm:px-10 md:order-1 md:col-span-6 md:mt-0 md:rounded-none md:px-11 md:py-10 md:shadow-none lg:col-span-5">
                        <div className="mx-auto w-full max-w-85">
                            <header className="mb-5 text-center md:mb-7">
                                <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                                    Sign In to your Account
                                </h1>
                                <p className="mt-1 text-xs text-slate-500 sm:text-[13px]">
                                    Mysave Express Agent Portal
                                </p>
                            </header>
                            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                                <div>
                                    <label
                                        htmlFor="username"
                                        className="mb-1.5 block text-xs font-semibold text-slate-700"
                                    >
                                        Username
                                    </label>
                                    <input
                                        id="username"
                                        name="username"
                                        type="text"
                                        autoComplete="username"
                                        value={username}
                                        onChange={(e) => setUsername(e.target.value)}
                                        placeholder="Enter Username"
                                        disabled={submitting}
                                        className="h-11 w-full rounded-xl border border-transparent bg-surface-input px-4 text-sm text-slate-900 placeholder:text-slate-400 outline-hidden transition focus:border-brand-600 focus:bg-white focus:ring-4 focus:ring-brand-600/15 disabled:cursor-not-allowed disabled:opacity-60"
                                    />
                                </div>
                                <div>
                                    <label
                                        htmlFor="password"
                                        className="mb-1.5 block text-xs font-semibold text-slate-700"
                                    >
                                        Password
                                    </label>
                                    <div className="relative">
                                        <input
                                            id="password"
                                            name="password"
                                            type={showPassword ? 'text' : 'password'}
                                            autoComplete="current-password"
                                            value={password}
                                            onChange={(e) => setPassword(e.target.value)}
                                            placeholder="Enter Password"
                                            disabled={submitting}
                                            className="h-11 w-full rounded-xl border border-transparent bg-surface-input pl-4 pr-11 text-sm text-slate-900 placeholder:text-slate-400 outline-hidden transition focus:border-brand-600 focus:bg-white focus:ring-4 focus:ring-brand-600/15 disabled:cursor-not-allowed disabled:opacity-60"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowPassword((prev) => !prev)}
                                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                                            className="absolute inset-y-0 right-1.5 flex w-9 items-center justify-center rounded-lg text-slate-400 outline-hidden transition hover:text-slate-600 focus-visible:ring-2 focus-visible:ring-brand-600"
                                        >
                                            <EyeIcon open={showPassword} />
                                        </button>
                                    </div>
                                </div>
                                {errorMsg ? (
                                    <div
                                        role="alert"
                                        className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
                                    >
                                        {errorMsg}
                                    </div>
                                ) : null}
                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className="mt-2 flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-linear-135 from-brand-700 to-brand-500 text-xs font-semibold tracking-wider text-white uppercase shadow-cta outline-hidden transition hover:brightness-105 focus-visible:ring-4 focus-visible:ring-brand-600/30 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-65"
                                >
                                    {submitting ? (
                                        <>
                                            <span className="size-4 animate-spin rounded-full border-2 border-white/35 border-t-white" />
                                            <span>Signing in...</span>
                                        </>
                                    ) : (
                                        'Sign In'
                                    )}
                                </button>
                            </form>
                        </div>
                    </div>
                </section>
            </div>
        </main>
    )
}
