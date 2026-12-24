type BindingsEnv = {
    MYSAVE_ACCESS_PHONE: string
    SESSION_SECRET: string
    SESSION_NAME: string
    ADMIN_USERNAME: string
    ADMIN_PASSWORD: string
    HYPERDRIVE: { connectionString: string }
    POSTGRES_URL: string
}
type VariablesEnv = {
    token: string
    agentId: string
}

export type Environment = {
    Bindings: BindingsEnv
    Variables: VariablesEnv
}