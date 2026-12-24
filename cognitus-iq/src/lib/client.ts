/** Chamadas do navegador ao servidor. */
export class CallError extends Error {
  /** status 0 = sem resposta (rede) */
  constructor(message: string, readonly status: number) { super(message) }
}

export async function post<T>(path: string, body: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  } catch {
    throw new CallError('Sem conexão com o servidor. Sua resposta continua aqui: tente de novo quando a internet voltar.', 0)
  }
  const data = await res.json().catch(() => null)
  if (!res.ok || data === null) throw new CallError((data as { error?: string } | null)?.error ?? 'Não foi possível concluir. Tente de novo em instantes.', res.status)
  return data as T
}

const KEY = 'cognitus:avaliacao'
/** A avaliação em curso fica só nesta aba. */
export const savedRef = {
  get: () => { try { return sessionStorage.getItem(KEY) } catch { return null } },
  set: (v: string | null) => { try { if (v) sessionStorage.setItem(KEY, v); else sessionStorage.removeItem(KEY) } catch { /* armazenamento bloqueado */ } },
}
