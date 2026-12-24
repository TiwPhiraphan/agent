import session from '../../lib/session'
import type { Result as InfoResult } from '../../worker/types/mysave/info'

export type AgentInfo = InfoResult['data']

export type InfoState = {
    data: AgentInfo | null
    loading: boolean
    initialized: boolean
    error: string | null
    errorCode: number | null
}

export type InfoUpdater =
    | Partial<AgentInfo>
    | ((prev: AgentInfo | null) => AgentInfo | null)

export type FetchInfoResult =
    | { ok: true; data: AgentInfo }
    | { ok: false; code: number; msg: string }

let state: InfoState = {
    data: null,
    loading: false,
    initialized: false,
    error: null,
    errorCode: null,
}

let inFlightFetch: Promise<FetchInfoResult> | null = null
const listeners = new Set<() => void>()

function emit() {
    for (const listener of listeners) {
        listener()
    }
}

function setState(next: InfoState) {
    state = next
    emit()
}

export const infoStore = {
    subscribe(listener: () => void): () => void {
        listeners.add(listener)
        return () => {
            listeners.delete(listener)
        }
    },

    getState(): InfoState {
        return state
    },

    get(): AgentInfo | null {
        return state.data
    },

    set(data: AgentInfo | null): void {
        setState({
            ...state,
            data,
            loading: false,
            initialized: true,
            error: null,
            errorCode: null,
        })
    },

    update(updater: InfoUpdater): void {
        const nextData =
            typeof updater === 'function'
                ? updater(state.data)
                : state.data
                  ? { ...state.data, ...updater }
                  : null

        setState({
            ...state,
            data: nextData,
        })
    },

    delete(): void {
        setState({
            data: null,
            loading: false,
            initialized: false,
            error: null,
            errorCode: null,
        })
    },

    async fetch(force = false): Promise<FetchInfoResult> {
        if (!force && state.initialized && state.data) {
            return { ok: true, data: state.data }
        }
        if (inFlightFetch) {
            return inFlightFetch
        }

        setState({
            ...state,
            loading: true,
            error: null,
            errorCode: null,
        })

        inFlightFetch = (async () => {
            try {
                const client = new session.init()
                const result = await client.fetch<undefined, InfoResult>(
                    'GET',
                    '/api/mysave/info',
                )
                if (result.code !== 200 || !result.data) {
                    const msg = result.msg || 'ไม่สามารถโหลดข้อมูลร้านค้าได้'
                    setState({
                        ...state,
                        loading: false,
                        initialized: true,
                        error: msg,
                        errorCode: result.code,
                    })
                    return { ok: false, code: result.code, msg }
                }
                setState({
                    data: result.data,
                    loading: false,
                    initialized: true,
                    error: null,
                    errorCode: null,
                })
                return { ok: true, data: result.data }
            } finally {
                inFlightFetch = null
            }
        })()

        return inFlightFetch
    },
}
