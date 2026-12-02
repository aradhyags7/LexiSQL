export const apiBase = (import.meta.env.VITE_API_BASE ?? '').replace(/\/$/, '')

export async function api<T>(path: string, body?: unknown, token = ''): Promise<T> {
  const response = await fetch(`${apiBase}/api${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  const data = await response.json()
  if (!response.ok) {
    const detail = data.detail
    if (Array.isArray(detail)) {
      throw new Error(detail.map((item) => `${item.loc?.slice(1).join('.') || 'Input'}: ${item.msg}`).join(' · '))
    }
    throw new Error(typeof detail === 'string' ? detail : detail?.message ?? `Request failed (${response.status})`)
  }
  return data as T
}

export function download(name: string, data: string, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function csv(columns: string[], rows: unknown[][]) {
  return [columns, ...rows].map((row) => row.map((value) => {
    const original = value == null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value)
    const safe = typeof value === 'string' && /^[\s\t]*[=+@-]/.test(original) ? `'${original}` : original
    return `"${safe.replaceAll('"', '""')}"`
  }).join(',')).join('\r\n')
}
