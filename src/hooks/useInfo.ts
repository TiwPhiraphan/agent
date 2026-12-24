import { useSyncExternalStore } from 'react'
import { infoStore, type AgentInfo, type InfoUpdater } from '../stores/info'

export function useInfo() {
    const snapshot = useSyncExternalStore(
        infoStore.subscribe,
        infoStore.getState,
        infoStore.getState,
    )

    return {
        info: snapshot.data,
        loading: snapshot.loading,
        initialized: snapshot.initialized,
        error: snapshot.error,
        errorCode: snapshot.errorCode,
        getInfo: (): AgentInfo | null => infoStore.get(),
        setInfo: (data: AgentInfo | null) => infoStore.set(data),
        updateInfo: (updater: InfoUpdater) => infoStore.update(updater),
        deleteInfo: () => infoStore.delete(),
        fetchInfo: (force?: boolean) => infoStore.fetch(force),
    }
}
