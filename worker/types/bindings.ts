export interface D1PreparedStatement {
    bind(...values: unknown[]): D1PreparedStatement
    first<T = Record<string, unknown>>(colName?: string): Promise<T | null>
    run<T = Record<string, unknown>>(): Promise<{ success: boolean; results?: T[]; meta: Record<string, unknown> }>
    all<T = Record<string, unknown>>(): Promise<{ success: boolean; results: T[]; meta: Record<string, unknown> }>
}

export interface D1Database {
    prepare(query: string): D1PreparedStatement
}

type BindingsEnv = {
    MYSAVE_ACCESS_PHONE: string
    SESSION_SECRET: string
    SESSION_NAME: string
    DB: D1Database
    HYPERDRIVE: { connectionString: string }
    POSTGRES_URL: string
}

type VariablesEnv = {
    token: string
    agentId: string
    userId: number
    username: string
}

export type Environment = {
    Bindings: BindingsEnv
    Variables: VariablesEnv
}
