import { createBrowserRouter, redirect } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import session from '../lib/session'
import AppLayout from './layouts/AppLayout'
import CreateOrderPage from './pages/CreateOrder'
import DropOffPage from './pages/DropOff'
import HomePage from './pages/Home'
import Login from './pages/Login'
import NotFound from './pages/NotFound'
import ParcelsPage from './pages/Parcels'
import PickupPage from './pages/Pickup'
import SessionPage from './pages/Session'
import { infoStore } from './stores/info'

type CheckSessionResponse = {
    code: number
    msg: string
    data: boolean
}

async function checkSession(): Promise<boolean> {
    const client = new session.init()
    const result = await client.fetch<undefined, CheckSessionResponse>(
        'POST',
        '/api/auth/check-session',
    )
    return result.code === 200 && result.data === true
}

async function requireAuthLoader() {
    const authenticated = await checkSession()
    if (!authenticated) {
        infoStore.delete()
        return redirect('/login')
    }
    await infoStore.fetch()
    return null
}

async function guestOnlyLoader() {
    const authenticated = await checkSession()
    if (authenticated) {
        return redirect('/')
    }
    return null
}

function SessionHydrateFallback() {
    return (
        <div className="flex min-h-dvh items-center justify-center bg-surface-app">
            <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 text-sm font-medium text-slate-600 shadow-xs">
                <span className="size-4 animate-spin rounded-full border-2 border-brand-600/25 border-t-brand-600" />
                <span>กำลังตรวจสอบสิทธิ์การใช้งาน...</span>
            </div>
        </div>
    )
}

const router = createBrowserRouter([
    {
        path: '/login',
        loader: guestOnlyLoader,
        HydrateFallback: SessionHydrateFallback,
        element: <Login />,
    },
    {
        path: '/',
        loader: requireAuthLoader,
        HydrateFallback: SessionHydrateFallback,
        element: <AppLayout />,
        children: [
            {
                index: true,
                element: <HomePage />,
            },
            {
                path: 'create-order',
                element: <CreateOrderPage />,
            },
            {
                path: 'drop-off',
                element: <DropOffPage />,
            },
            {
                path: 'parcels',
                element: <ParcelsPage />,
            },
            {
                path: 'pickup',
                element: <PickupPage />,
            },
            {
                path: 'session',
                element: <SessionPage />,
            },
        ],
    },
    {
        path: '*',
        element: <NotFound />,
    },
])

export default function Router() {
    return <RouterProvider router={router} />
}
