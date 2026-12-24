export type HttpMethod =
  | 'GET'
  | 'POST'
  | 'PUT'
  | 'PATCH'
  | 'DELETE'
  | 'HEAD'
  | 'OPTIONS'

export type ClientTarget = `/api/${string}`
export type ServerTarget = `https://${string}`

export type SessionFailure = {
  code: number
  msg: string
  data: null
}

function isBodylessMethod(method: HttpMethod): boolean {
  return method === 'GET' || method === 'HEAD'
}

function appendQueryParams(url: string, payload: Record<string, unknown>): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(payload)) {
    if (value !== undefined && value !== null) {
      params.append(key, String(value))
    }
  }
  const query = params.toString()
  if (!query) return url
  return `${url}${url.includes('?') ? '&' : '?'}${query}`
}

function isRawBody(payload: unknown): payload is NonNullable<RequestInit['body']> {
  return (
    typeof payload === 'string' ||
    payload instanceof FormData ||
    payload instanceof URLSearchParams ||
    payload instanceof Blob ||
    payload instanceof ArrayBuffer ||
    ArrayBuffer.isView(payload)
  )
}

function extractErrorCode(data: unknown, fallback: number): number {
  if (typeof data === 'object' && data !== null && 'code' in data && typeof data.code === 'number') {
    return data.code
  }
  return fallback
}

function extractErrorMessage(data: unknown, response: Response): string {
  if (typeof data === 'object' && data !== null) {
    if ('msg' in data && typeof data.msg === 'string' && data.msg) {
      return data.msg
    }
    if ('message' in data && typeof data.message === 'string' && data.message) {
      return data.message
    }
  }
  if (typeof data === 'string' && data.trim()) {
    return data
  }
  return `HTTP ${response.status} ${response.statusText}`.trim()
}

export class init {
  private readonly token?: string
  readonly isServer: boolean

  constructor(token?: string) {
    this.token = token || undefined
    this.isServer = Boolean(this.token)
  }

  async fetch<Req = unknown, Res = unknown>(
    method: HttpMethod,
    url: ClientTarget | ServerTarget,
    payload?: Req,
    options: Pick<RequestInit, 'signal'> = {},
  ): Promise<Res | SessionFailure> {
    try {
      const headers = new Headers()
      headers.set('Accept', 'application/json')

      if (this.isServer && this.token) {
        headers.set('Authorization', this.token)
      }

      let targetUrl: string = url
      const requestInit: RequestInit = {
        method,
        headers,
        signal: options.signal,
      }

      if (!this.isServer && targetUrl.startsWith('/')) {
        requestInit.credentials = 'include'
      }

      if (payload !== undefined) {
        if (isBodylessMethod(method)) {
          if (typeof payload === 'object' && payload !== null && !isRawBody(payload)) {
            targetUrl = appendQueryParams(targetUrl, payload as Record<string, unknown>)
          }
        } else if (isRawBody(payload)) {
          requestInit.body = payload
        } else {
          headers.set('Content-Type', 'application/json')
          requestInit.body = JSON.stringify(payload)
        }
      }

      const response = await fetch(targetUrl, requestInit)

      let data: unknown = undefined
      if (response.status !== 204) {
        const text = await response.text()
        if (text) {
          const contentType = response.headers.get('content-type') ?? ''
          const looksLikeJson = text.startsWith('{') || text.startsWith('[')
          if (contentType.includes('application/json') || looksLikeJson) {
            try {
              data = JSON.parse(text)
            } catch {
              data = text
            }
          } else {
            data = text
          }
        }
      }

      if (!response.ok) {
        return {
          code: extractErrorCode(data, response.status),
          msg: extractErrorMessage(data, response),
          data: null,
        }
      }

      return data as Res
    } catch (error) {
      return {
        code: 500,
        msg: error instanceof Error ? error.message : 'Request failed.',
        data: null,
      }
    }
  }
}

const session = {
  init,
}

export default session
