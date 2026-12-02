import type { ReactNode } from 'react'

export function Panel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return <section className="panel"><header className="panel-head"><h2>{title}</h2>{action}</header>{children}</section>
}

export function Notice({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return children ? <p role={error ? 'alert' : 'status'} className={error ? 'notice error' : 'notice'}>{children}</p> : null
}

export function Json({ value }: { value: unknown }) {
  return <pre>{JSON.stringify(value, null, 2)}</pre>
}
