import { useEffect, useState } from 'react'
import { AudioLines, BookOpen, Database, FlaskConical, KeyRound, ListFilter, Moon, Scale, Sun, Table2 } from 'lucide-react'
import { api } from './api'
import { DataManagement, Knowledge, Observatory } from './workspaces/Data'
import { Query } from './workspaces/Query'
import type { Samples } from './workspaces/Query'
import { Research } from './workspaces/Research'
import { Stenography } from './workspaces/Stenography'

const navigation = [
  { key: 'query', label: 'Query Intelligence', icon: ListFilter },
  { key: 'research', label: 'Research Laboratory', icon: FlaskConical },
  { key: 'knowledge', label: 'Knowledge Explorer', icon: BookOpen },
  { key: 'observatory', label: 'Database Observatory', icon: Database },
  { key: 'stenography', label: 'Stenography Studio', icon: AudioLines },
  { key: 'data', label: 'Data Management', icon: Table2 },
] as const

type Health = { database: string; table_counts: Record<string, number>; rag_glossary_terms: number; dataset_origin: string }

export default function App() {
  const [active, setActive] = useState<typeof navigation[number]['key']>('query')
  const [theme, setTheme] = useState(() => localStorage.getItem('lexisql_theme') === 'dark' ? 'dark' : 'light')
  const [health, setHealth] = useState<Health>()
  const [offline, setOffline] = useState(false)
  const [samples, setSamples] = useState<Samples>([])
  const [token, setToken] = useState('')
  const [draftToken, setDraftToken] = useState('')
  const [showAccess, setShowAccess] = useState(false)
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('lexisql_theme', theme)
  }, [theme])
  useEffect(() => {
    let current = true
    void api<Health>('/health', undefined, token).then((data) => {
      if (current) { setHealth(data); setOffline(false) }
    }).catch(() => {
      if (current) { setHealth(undefined); setOffline(true) }
    })
    return () => { current = false }
  }, [token])
  useEffect(() => {
    void api<Samples>('/sample-queries').then(setSamples).catch(() => setSamples([]))
  }, [])
  const connected = health?.database === 'connected'
  const totals = health?.table_counts
  return <div className="application">
    <a className="skip-link" href="#workspace">Skip to workspace</a>
    <header className="topbar">
      <div className="identity"><div className="mark"><Scale size={21} /></div><div><strong>LexiSQL</strong><span>Judicial data workspace</span></div></div>
      <div className="controls">
        <span className="connection" role="status"><i className={connected ? 'online' : ''} />{connected ? 'SQLite connected' : offline || health ? 'Database unavailable' : 'Connecting'}</span>
        <button className="secondary" aria-expanded={showAccess} onClick={() => { setShowAccess(!showAccess); setDraftToken('') }}><KeyRound size={15} /> Access</button>
        <button className="secondary icon-button" aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          onClick={() => setTheme((current) => current === 'light' ? 'dark' : 'light')}>{theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}</button>
      </div>
    </header>
    {showAccess && <form className="access-panel controls" onSubmit={(event) => {
      event.preventDefault(); setToken(draftToken.trim()); setDraftToken(''); setShowAccess(false)
    }}><label>Bearer token <input type="password" autoComplete="off" value={draftToken} onChange={(event) => setDraftToken(event.target.value)} /></label>
      <button disabled={!draftToken.trim()}>Set session token</button>
      <button className="secondary" type="button" disabled={!token} onClick={() => { setToken(''); setDraftToken(''); setShowAccess(false) }}>Clear token</button>
      <small>{token ? 'A token is active for this page.' : 'Protected operations require a token.'}</small>
    </form>}
    <div className="application-body">
      <aside className="sidebar"><nav aria-label="Workspaces">
        {navigation.map(({ key, label, icon: Icon }) => <button key={key} className={active === key ? 'nav-item current' : 'nav-item'}
          aria-current={active === key ? 'page' : undefined} onClick={() => setActive(key)}><Icon size={17} />{label}</button>)}
      </nav>
        {totals && <div className="dataset-status"><strong>{health?.dataset_origin === 'bundled_synthetic' ? 'Bundled synthetic dataset' : 'Configured dataset'}</strong>
          <span>{(totals.cases ?? 0).toLocaleString()} cases · {Object.keys(totals).length} tables</span></div>}
      </aside>
      <main id="workspace">
        <Query samples={samples} visible={active === 'query'} token={token} key={token} />
        {active === 'research' && <Research token={token} />}
        {active === 'knowledge' && <Knowledge />}
        {active === 'observatory' && <Observatory token={token} />}
        {active === 'stenography' && <Stenography key={token} token={token} />}
        {active === 'data' && <DataManagement token={token} />}
      </main>
    </div>
  </div>
}
