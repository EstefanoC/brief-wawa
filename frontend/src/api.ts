// Typed client for the NestJS API (documented in Swagger at /docs).
// The data types (Route, Unit, Duty…) are global: see types/global.d.ts.

export class ApiError extends Error {
  readonly status: number
  readonly errorCode?: string
  readonly conflict?: DutyConflict
  /** 409 UNIT_HAS_DUTIES: how many duties deleting the unit would also delete. */
  readonly duties?: number

  constructor(status: number, body: unknown) {
    const data = (body ?? {}) as {
      message?: string | string[]
      errorCode?: string
      conflict?: DutyConflict
      duties?: number
    }
    const message = Array.isArray(data.message) ? data.message.join('. ') : data.message
    super(message || `Error ${status}`)
    this.status = status
    this.errorCode = data.errorCode
    this.conflict = data.conflict
    this.duties = data.duties
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, { message: 'No se pudo conectar con el servidor. ¿Está corriendo el backend?' })
  }
  const text = await response.text()
  const data: unknown = text ? JSON.parse(text) : undefined
  if (!response.ok) {
    throw new ApiError(response.status, data)
  }
  return data as T
}

export const api = {
  routes: {
    list: () => request<Route[]>('GET', '/routes'),
    get: (id: string) => request<Route>('GET', `/routes/${id}`),
    create: (input: RouteInput) => request<Route>('POST', '/routes', input),
    update: (id: string, input: RouteUpdateInput) => request<Route>('PUT', `/routes/${id}`, input),
    remove: (id: string) => request<void>('DELETE', `/routes/${id}`),
  },
  units: {
    list: () => request<Unit[]>('GET', '/units'),
    create: (input: UnitInput) => request<Unit>('POST', '/units', input),
    update: (id: string, input: UpdateUnitInput) => request<Unit>('PUT', `/units/${id}`, input),
    // Without cascade, a unit with duties answers 409 UNIT_HAS_DUTIES with a warning to confirm.
    remove: (id: string, cascade = false) => request<void>('DELETE', `/units/${id}${cascade ? '?cascade=true' : ''}`),
  },
  duties: {
    listByRoute: (routeId: string) => request<Duty[]>('GET', `/duties?routeId=${routeId}`),
    create: (input: DutyInput) => request<Duty>('POST', '/duties', input),
    update: (id: string, input: DutyInput) => request<Duty>('PUT', `/duties/${id}`, input),
    remove: (id: string) => request<void>('DELETE', `/duties/${id}`),
  },
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado'
}
