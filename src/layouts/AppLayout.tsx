import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import session from '../../lib/session'
import TopUpModal from '../components/TopUpModal'
import { useInfo } from '../hooks/useInfo'
import { formatBalance } from '../lib/format'

type NavItem = {
    to: string
    label: string
    end?: boolean
    icon: ReactNode
}

const NAV_ITEMS: NavItem[] = [
    {
        to: '/',
        label: 'หน้าแรก',
        end: true,
        icon: (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-5 shrink-0">
                <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6h-5v6H4a1 1 0 0 1-1-1v-9.5Z"
                />
            </svg>
        ),
    },
    {
        to: '/create-order',
        label: 'สร้างออเดอร์พัสดุ',
        icon: (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-5 shrink-0">
                <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 4.5v15m7.5-7.5h-15"
                />
            </svg>
        ),
    },
    {
        to: '/drop-off',
        label: 'Drop-Off',
        icon: (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-5 shrink-0">
                <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M21 8.25V17a2 2 0 0 1-1.08 1.78l-7 3.5a2 2 0 0 1-1.84 0l-7-3.5A2 2 0 0 1 3 17V8.25m18 0-9 4.5m9-4.5-9-4.5-9 4.5m9 4.5-9-4.5m9 4.5v9"
                />
            </svg>
        ),
    },
    {
        to: '/parcels',
        label: 'รายการพัสดุ',
        icon: (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-5 shrink-0">
                <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M8.25 6.75h12M8.25 12h12m-12 5.25h12M3.75 6.75h.007v.008H3.75V6.75Zm0 5.25h.007v.008H3.75V12Zm0 5.25h.007v.008H3.75v-.008Z"
                />
            </svg>
        ),
    },
    {
        to: '/pickup',
        label: 'เรียกเข้ารับพัสดุ',
        icon: (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-5 shrink-0">
                <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M8.25 18.75a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 0 1-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m3 0h1.125c.621 0 1.129-.504 1.09-1.124a17.902 17.902 0 0 0-3.213-9.193 2.056 2.056 0 0 0-1.58-.86H14.25M16.5 18.75h-2.25m0-11.177v-.958c0-.568-.422-1.048-.987-1.106a48.554 48.554 0 0 0-10.026 0 1.106 1.106 0 0 0-.987 1.106v7.635m12-6.677v6.677m0 4.5v-4.5m0 0h-12"
                />
            </svg>
        ),
    },
]

export default function AppLayout() {
    const navigate = useNavigate()
    const location = useLocation()
    const { info, loading, initialized, error, errorCode, fetchInfo, deleteInfo } = useInfo()
    const [sidebarOpen, setSidebarOpen] = useState(false)
    const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
    const [topUpOpen, setTopUpOpen] = useState(false)
    const [loggingOut, setLoggingOut] = useState(false)
    const redirectingToLogin = useRef(false)

    const handleLogout = useCallback(async () => {
        if (loggingOut || redirectingToLogin.current) return
        redirectingToLogin.current = true
        setLoggingOut(true)
        try {
            const client = new session.init()
            await client.fetch('POST', '/api/auth/logout', undefined, {
                signal: AbortSignal.timeout(5_000),
            })
        } finally {
            deleteInfo()
            setLoggingOut(false)
            navigate('/login', { replace: true })
        }
    }, [loggingOut, deleteInfo, navigate])

    useEffect(() => {
        if (redirectingToLogin.current) return
        if (!initialized) {
            void fetchInfo()
            return
        }
        if (errorCode === 401 || errorCode === 403) {
            void handleLogout()
        }
    }, [initialized, error, errorCode, fetchInfo, deleteInfo, handleLogout])

    useEffect(() => {
        if (!sidebarOpen) return
        function handleKeyDown(event: KeyboardEvent) {
            if (event.key === 'Escape') {
                setSidebarOpen(false)
            }
        }
        window.addEventListener('keydown', handleKeyDown)
        return () => window.removeEventListener('keydown', handleKeyDown)
    }, [sidebarOpen])

    const activeItem =
        NAV_ITEMS.find((item) =>
            item.end ? location.pathname === item.to : location.pathname.startsWith(item.to),
        ) ?? NAV_ITEMS[0]

    if (!initialized && loading) {
        return (
            <div className="flex min-h-dvh items-center justify-center bg-surface-app">
                <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 text-sm font-medium text-slate-600 shadow-xs">
                    <span className="size-4 animate-spin rounded-full border-2 border-brand-600/25 border-t-brand-600" />
                    <span>กำลังโหลดข้อมูลร้านค้า...</span>
                </div>
            </div>
        )
    }

    if (errorCode === 401 || errorCode === 403) {
        return (
            <div className="flex min-h-dvh items-center justify-center bg-surface-app">
                <div role="status" className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 text-sm font-medium text-slate-600 shadow-xs">
                    <span className="size-4 animate-spin rounded-full border-2 border-brand-600/25 border-t-brand-600" />
                    <span>กำลังกลับไปหน้าเข้าสู่ระบบ...</span>
                </div>
            </div>
        )
    }

    return (
        <div className="flex min-h-dvh bg-surface-app text-slate-900 lg:h-dvh lg:overflow-hidden">
            {sidebarOpen ? (
                <div
                    aria-hidden="true"
                    className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-[1px] lg:hidden"
                    onClick={() => setSidebarOpen(false)}
                />
            ) : null}

            <aside
                aria-label="เมนูหลัก"
                className={`fixed select-none inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col border-r border-slate-200 bg-white transition-[width,transform] duration-200 ease-out lg:static lg:h-full lg:min-h-0 lg:translate-x-0 ${
                    sidebarCollapsed ? 'lg:w-20' : 'lg:w-64'
                } ${
                    sidebarOpen ? 'translate-x-0' : '-translate-x-full'
                }`}
            >
                <div className={`flex h-16 items-center justify-between border-b border-slate-200 px-5 ${sidebarCollapsed ? 'lg:justify-center lg:px-2' : ''}`}>
                    <div className="flex items-center gap-2.5">
                        <div className="flex items-center justify-center">
                            <img className={`size-10 ${sidebarCollapsed ? 'lg:size-8' : ''}`} src="/apple-touch-icon.png" alt="Mysave Agent" draggable="false" onContextMenu={(e) => e.preventDefault()} />
                        </div>
                        <div className={`min-w-0 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                            <div className="truncate text-sm font-bold tracking-tight text-slate-900">
                                Mysave Express
                            </div>
                            <div className="truncate text-[11px] font-medium text-slate-500">
                                Agent Portal
                            </div>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => setSidebarOpen(false)}
                        aria-label="ปิดเมนู"
                        className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 lg:hidden"
                    >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-5">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>

                <nav id="primary-navigation" className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-4">
                    {NAV_ITEMS.map((item) => (
                        <NavLink
                            key={item.to}
                            to={item.to}
                            end={item.end}
                            onClick={() => setSidebarOpen(false)}
                            title={sidebarCollapsed ? item.label : undefined}
                            className={({ isActive }) =>
                                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                                    sidebarCollapsed ? 'lg:justify-center lg:px-0' : ''
                                } ${
                                    isActive
                                        ? 'bg-[#E5F3F0] font-semibold text-[#126E65]'
                                        : 'text-slate-600 hover:bg-[#F0F6F5] hover:text-[#183C43]'
                                }`
                            }
                        >
                            {item.icon}
                            <span className={sidebarCollapsed ? 'lg:sr-only' : undefined}>{item.label}</span>
                        </NavLink>
                    ))}
                </nav>

                <div className={`border-t border-slate-200 p-3 ${sidebarCollapsed ? 'lg:p-2' : ''}`}>
                    {info ? (
                        <div className={`mb-2 rounded-xl bg-surface-app px-3.5 py-2.5 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                            <div className="truncate text-xs font-semibold text-slate-800">
                                {info.agentName || info.customerName}
                            </div>
                            <div className="mt-0.5 truncate text-[11px] tabular-nums text-slate-500">
                                {info.mobile}
                            </div>
                        </div>
                    ) : null}
                    <button
                        type="button"
                        onClick={handleLogout}
                        disabled={loggingOut}
                        title={sidebarCollapsed ? 'ออกจากระบบ' : undefined}
                        className={`flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3.5 py-2 text-sm font-medium text-slate-600 transition hover:bg-rose-50 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-60 ${
                            sidebarCollapsed ? 'lg:justify-center lg:px-0' : ''
                        }`}
                    >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-4 shrink-0">
                            <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15m3 0 3-3m0 0-3-3m3 3H9"
                            />
                        </svg>
                        <span className={sidebarCollapsed ? 'lg:sr-only' : undefined}>
                            {loggingOut ? 'กำลังออกจากระบบ...' : 'ออกจากระบบ'}
                        </span>
                    </button>
                </div>
            </aside>

            <main className="flex min-w-0 flex-1 flex-col lg:min-h-0 lg:overflow-y-auto lg:scrollbar-gutter-stable">
                <header className="z-20 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6">
                    <div className="flex min-w-0 items-center gap-3">
                        <button
                            type="button"
                            onClick={() => setSidebarOpen((prev) => !prev)}
                            aria-label="เปิดเมนู"
                            aria-expanded={sidebarOpen}
                            className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:outline-hidden lg:hidden"
                        >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="size-5">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
                            </svg>
                        </button>
                        <button
                            type="button"
                            onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
                            aria-label={sidebarCollapsed ? 'ขยายเมนู' : 'ย่อเมนูให้เหลือไอคอน'}
                            aria-expanded={!sidebarCollapsed}
                            aria-controls="primary-navigation"
                            title={sidebarCollapsed ? 'ขยายเมนู' : 'ย่อเมนู'}
                            className="hidden size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-[#168579] focus-visible:outline-hidden lg:flex"
                        >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-5" aria-hidden="true">
                                <rect x="3" y="3" width="18" height="18" rx="2" />
                                <path strokeLinecap="round" d="M9 3v18" />
                                <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    d={sidebarCollapsed ? 'm12 15 3-3-3-3' : 'm15 15-3-3 3-3'}
                                />
                            </svg>
                        </button>
                        <h1 className="truncate text-base font-bold text-slate-900 sm:text-lg">
                            {activeItem.label}
                        </h1>
                    </div>

                    <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                        <div className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-surface-app px-3 py-1.5 sm:flex">
                            <span className="text-xs font-medium text-slate-500">รหัสร้านค้า</span>
                            <span className="text-xs font-bold tabular-nums text-slate-900">
                                {info?.agentCode || '-'}
                            </span>
                        </div>

                        <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-surface-app px-2.5 py-1.5 sm:hidden">
                            <span className="text-[11px] font-bold tabular-nums text-slate-800">
                                {info?.agentCode || '-'}
                            </span>
                        </div>

                        <button
                            type="button"
                            onClick={() => setTopUpOpen(true)}
                            title="คลิกเพื่อเติมเงิน"
                            className="flex cursor-pointer items-center gap-2 rounded-xl border border-brand-600/20 bg-brand-600/8 px-3 py-1.5 text-left transition hover:border-brand-600/40 hover:bg-brand-600/12 focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:outline-hidden"
                        >
                            <svg
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.9"
                                className="size-4 shrink-0 text-brand-700"
                            >
                                <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    d="M21 12a2.25 2.25 0 0 0-2.25-2.25H15a3 3 0 1 1-6 0H5.25A2.25 2.25 0 0 0 3 12m18 0v6a2.25 2.25 0 0 1-2.25 2.25H5.25A2.25 2.25 0 0 1 3 18v-6m18 0V9M3 12V9m18 0a2.25 2.25 0 0 0-2.25-2.25H5.25A2.25 2.25 0 0 0 3 9m18 0V6a2.25 2.25 0 0 0-2.25-2.25H5.25A2.25 2.25 0 0 0 3 6v3"
                                />
                            </svg>
                            <div className="flex items-baseline gap-1.5">
                                <span className="text-xs font-bold tabular-nums text-brand-700 sm:text-sm">
                                    ฿{formatBalance(info?.balance)}
                                </span>
                            </div>
                        </button>
                    </div>
                </header>

                <section className="flex-1 px-4 pb-4 pt-4 sm:px-6 sm:pb-6 sm:pt-4">
                    {error && !info ? (
                        <div className="mx-auto max-w-xl rounded-2xl border border-rose-200 bg-white p-6">
                            <h2 className="text-base font-bold text-rose-700">
                                ไม่สามารถโหลดข้อมูลร้านค้าได้
                            </h2>
                            <p className="mt-1 text-sm text-slate-600">{error}</p>
                            <button
                                type="button"
                                onClick={() => void fetchInfo(true)}
                                className="mt-4 inline-flex h-10 cursor-pointer items-center justify-center rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white transition hover:bg-brand-700"
                            >
                                ลองใหม่อีกครั้ง
                            </button>
                        </div>
                    ) : (
                        <Outlet />
                    )}
                </section>
            </main>

            <TopUpModal
                open={topUpOpen}
                onClose={() => setTopUpOpen(false)}
            />
        </div>
    )
}
