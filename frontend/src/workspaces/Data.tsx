import { useEffect, useRef, useState } from 'react'
import { api } from '../api'
import { Json, Notice, Panel } from './shared'
import { useAction } from './useAction'

type Datasets = { profiles: Record<string, number>; active: string; files: string[] }
type Glossary = { term: string; synonyms: string[]; legal_definition: string; sql_mapping: { sql_snippet: string } }
type Graph = {
  tables: Record<string, Record<string, string>>
  relationships: { source: string; source_column: string; target: string; target_column: string; key: string }[]
  statutes: { name: string; abbreviation: string; note: string; source: string; commencement?: string }[]
}
type Observation = {
  filename: string; bytes: number; table_counts: Record<string, number>; cache_policy: string
  workload: { name: string; first_execution_ms: number | null; subsequent_median_ms: number | null; error_code?: string;
    optimization_opportunities: string[];
    sql: string; plan?: { steps: string[]; used_indexes: string[]; table_scans: string[]; temporary_sorts: string[] } }[]
}

const POSITIONS: Record<string, [number, number]> = {
  courts: [0.18, 0.16], judges: [0.82, 0.16], cases: [0.5, 0.48],
  parties: [0.16, 0.48], hearings: [0.84, 0.48],
  acts_sections: [0.18, 0.82], orders_judgments: [0.8, 0.82],
}

function SchemaDiagram({ graph, selected, select }: { graph: Graph; selected: string; select: (table: string) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const diagram = canvas.current
    const drawing = diagram?.getContext('2d')
    if (!diagram || !drawing) return
    drawing.clearRect(0, 0, diagram.width, diagram.height)
    for (const edge of graph.relationships) {
      const start = POSITIONS[edge.source]
      const end = POSITIONS[edge.target]
      if (!start || !end) continue
      const active = [edge.source, edge.target].includes(selected)
      drawing.strokeStyle = active ? '#569d83' : '#8f9d96'
      drawing.lineWidth = active ? 2 : 0.8
      drawing.beginPath()
      drawing.moveTo(start[0] * diagram.width, start[1] * diagram.height)
      drawing.lineTo(end[0] * diagram.width, end[1] * diagram.height)
      drawing.stroke()
    }
  }, [graph, selected])
  return <>
    <div className="schema-diagram" role="group" aria-label="Schema graph">
      <canvas ref={canvas} width={520} height={240} aria-hidden="true" />
      {Object.keys(graph.tables).filter((table) => POSITIONS[table]).map((table) => <button
        key={table} className={table === selected ? 'selected' : 'secondary'} aria-pressed={table === selected}
        onClick={() => select(table)} style={{ left: `${POSITIONS[table][0] * 100}%`, top: `${POSITIONS[table][1] * 100}%` }}>{table}</button>)}
    </div>
    <div className="controls node-list" role="group" aria-label="Select a table">
      {Object.keys(graph.tables).map((table) => <button className={table === selected ? 'selected' : 'secondary'}
        key={table} onClick={() => select(table)} aria-pressed={table === selected}>{table}</button>)}
    </div>
  </>
}

export function Knowledge() {
  const [graph, setGraph] = useState<Graph>()
  const [glossary, setGlossary] = useState<Glossary[]>([])
  const [table, setTable] = useState('cases')
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    void Promise.all([api<Graph>('/knowledge/graph'), api<{ terms: Glossary[] }>('/glossary')])
      .then(([schema, terms]) => { setGraph(schema); setGlossary(terms.terms) })
      .catch((failure: Error) => setError(failure.message))
  }, [])
  const edges = graph?.relationships.filter((edge) => edge.source === table || edge.target === table) ?? []
  const terms = glossary.filter((term) => [term.term, ...term.synonyms].join(' ').toLowerCase().includes(search.toLowerCase()))
  return <div className="workspace"><header className="workspace-head"><div><h1>Judicial Knowledge Explorer</h1><p>Trace legal vocabulary to the columns, citations, and foreign keys it uses.</p></div></header>
    <Notice error>{error}</Notice>
    <div className="two-column">
      <Panel title="Schema relationships">
        {graph && <><SchemaDiagram graph={graph} selected={table} select={setTable} /><h3>{table}</h3><ul className="plain-list">{edges.map((edge) => {
          const other = edge.source === table ? edge.target : edge.source
          return <li key={edge.key}><button className="text-button" onClick={() => setTable(other)}>{edge.key}</button></li>
        })}</ul><details><summary>Columns and types</summary><Json value={graph.tables[table]} /></details></>}
      </Panel>
      <Panel title="Statutory provenance">
        {graph?.statutes.map((statute) => <article key={statute.abbreviation} className="record">
          <h3>{statute.name}</h3><p>{statute.note}</p>
          {statute.commencement && <p>General commencement {statute.commencement}</p>}
          <a href={statute.source} target="_blank" rel="noreferrer">Official source</a>
        </article>)}
      </Panel>
    </div>
    <Panel title="Legal glossary" action={<input aria-label="Search glossary" placeholder="Search term or synonym" value={search} onChange={(event) => setSearch(event.target.value)} />}>
      <div className="glossary-grid">{terms.map((entry) => <details key={entry.term}><summary>{entry.term}</summary><p>{entry.legal_definition}</p>
        <p className="muted">{entry.synonyms.join(', ')}</p><code>{entry.sql_mapping.sql_snippet}</code></details>)}</div>
      {graph && terms.length === 0 && <p className="muted">No glossary terms match.</p>}
    </Panel>
  </div>
}

export function Observatory({ token }: { token: string }) {
  const [datasets, setDatasets] = useState<Datasets>()
  const [selected, setSelected] = useState('')
  const [data, setData] = useState<Observation>()
  const [loadError, setLoadError] = useState('')
  const action = useAction()
  useEffect(() => {
    void api<Datasets>('/datasets').then(setDatasets).catch((error: Error) => setLoadError(error.message))
  }, [])
  const measure = () => action.run(async () => {
    setData(await api<Observation>(`/observatory${selected ? `?dataset=${encodeURIComponent(selected)}` : ''}`, undefined, token))
  })
  return <div className="workspace"><header className="workspace-head"><div><h1>Database Observatory</h1><p>Measure the same read-only workload on the active dataset or a generated snapshot.</p></div></header>
    <Panel title="Workload measurement"><div className="controls"><label>Dataset <select value={selected} onChange={(event) => setSelected(event.target.value)}>
      <option value="">{datasets?.active ?? 'Active dataset'}</option>{datasets?.files.map((file) => <option key={file}>{file}</option>)}</select></label>
      <button disabled={action.busy} onClick={() => void measure()}>{action.busy ? 'Measuring…' : 'Measure workload'}</button></div>
      <Notice error>{action.error || loadError}</Notice>
    </Panel>
    {data && <Panel title={data.filename} action={<span className="tag">{(data.bytes / 1024).toFixed(1)} KiB</span>}>
      <div className="stats">{Object.entries(data.table_counts).map(([table, count]) => <div key={table}><span>{table}</span><strong>{count.toLocaleString()}</strong></div>)}</div>
      <p className="muted">{data.cache_policy}</p>
      {data.workload.map((probe) => <details open key={probe.name}><summary>{probe.name.replaceAll('_', ' ')}
        {probe.first_execution_ms == null ? ` · ${probe.error_code}` : ` · ${probe.first_execution_ms} ms first / ${probe.subsequent_median_ms} ms subsequent median`}</summary>
        <pre>{probe.sql}{'\n\n'}{probe.plan?.steps.join('\n')}</pre>
        {probe.plan && <p className="muted">{probe.plan.used_indexes.length} indexed operations · {probe.plan.table_scans.length} full scans · {probe.plan.temporary_sorts.length} temporary sorts</p>}
        {probe.optimization_opportunities.map((item) => <p key={item}>{item}</p>)}</details>)}
    </Panel>}
  </div>
}

export function DataManagement({ token }: { token: string }) {
  const [inventory, setInventory] = useState<Datasets>()
  const [loadError, setLoadError] = useState('')
  const [name, setName] = useState('synthetic-small')
  const [profile, setProfile] = useState('small')
  const [seed, setSeed] = useState(42)
  const [generated, setGenerated] = useState<unknown>()
  const [format, setFormat] = useState('csv')
  const [table, setTable] = useState('cases')
  const [dataset, setDataset] = useState('')
  const [source, setSource] = useState('')
  const [content, setContent] = useState('')
  const [mapping, setMapping] = useState('{}')
  const [authorized, setAuthorized] = useState(false)
  const [imported, setImported] = useState<{ valid: boolean; dry_run: boolean }>()
  const generate = useAction()
  const ingest = useAction()
  useEffect(() => {
    void api<Datasets>('/datasets').then(setInventory).catch((error: Error) => setLoadError(error.message))
  }, [])
  function importData(dryRun: boolean) {
    if (!dryRun && !window.confirm(`Import these records into ${dataset || inventory?.active || 'the active dataset'}?`)) return
    void ingest.run(async () => {
      setImported(await api(`/datasets/import${dataset ? `?dataset=${encodeURIComponent(dataset)}` : ''}`,
        { format, table, source_label: source, content, field_map: JSON.parse(mapping), authorized, dry_run: dryRun }, token))
    })
  }
  return <div className="workspace"><header className="workspace-head"><div><h1>Data Management</h1><p>Generate fictional benchmarks and validate authorized imports before committing them.</p></div></header>
    {!token && <Notice>Enter an administrator token under Access to generate or import datasets.</Notice>}
    <Notice error>{loadError}</Notice>
    <Panel title="Synthetic dataset">
      <form className="stack" onSubmit={(event) => {
        event.preventDefault()
        if (profile === 'stress' && !window.confirm('Generate a dataset with one million synthetic cases?')) return
        void generate.run(async () => {
          setGenerated(await api('/datasets/generate', { name, profile, seed }, token))
          setInventory(await api('/datasets'))
        })
      }}>
        <div className="controls"><label>Snapshot name <input required pattern="[a-zA-Z0-9_\-]+" value={name} onChange={(event) => setName(event.target.value)} /></label>
          <label>Profile <select value={profile} onChange={(event) => setProfile(event.target.value)}>
            {Object.entries(inventory?.profiles ?? { small: 600 }).map(([key, count]) => <option key={key} value={key}>{key} ({count.toLocaleString()} cases)</option>)}</select></label>
          <label>Seed <input type="number" min="0" max="2147483647" value={seed} onChange={(event) => setSeed(Number(event.target.value))} /></label>
          <button disabled={!token || generate.busy}>{generate.busy ? 'Generating…' : 'Generate dataset'}</button></div>
      </form>
      <Notice error>{generate.error}</Notice>{generated != null && <Json value={generated} />}
    </Panel>
    <Panel title="Authorized source import">
      <div className="stack"><div className="controls">
        <label>Destination <select value={dataset} onChange={(event) => { setDataset(event.target.value); setImported(undefined) }}>
          <option value="">{inventory?.active ?? 'Active dataset'}</option>{inventory?.files.map((file) => <option key={file}>{file}</option>)}</select></label>
        <label>Format <select value={format} onChange={(event) => { setFormat(event.target.value); setImported(undefined) }}>
          <option value="csv">CSV</option><option value="json">JSON</option><option value="structured_document">Structured document JSON</option></select></label>
        <label>Table for CSV or array <select value={table} onChange={(event) => { setTable(event.target.value); setImported(undefined) }}>
          {['courts', 'judges', 'cases', 'parties', 'hearings', 'orders_judgments', 'acts_sections'].map((item) => <option key={item}>{item}</option>)}</select></label>
      </div>
      <label>Source label <input value={source} onChange={(event) => { setSource(event.target.value); setImported(undefined) }} /></label>
      <label>Load local file <input type="file" accept=".csv,.json,text/csv,application/json" onChange={(event) => {
        const file = event.target.files?.[0]
        if (file) void ingest.run(async () => {
          if (file.size > 2_000_000) throw new Error('The file exceeds the 2 MB import limit.')
          setImported(undefined); setContent(await file.text())
        })
      }} /></label>
      <label>Source content <textarea className="code-input" rows={7} value={content} onChange={(event) => { setContent(event.target.value); setImported(undefined) }} /></label>
      <label>Field mapping (JSON object) <input className="code-input" value={mapping} onChange={(event) => { setMapping(event.target.value); setImported(undefined) }} /></label>
      <label className="check"><input type="checkbox" checked={authorized} onChange={(event) => { setAuthorized(event.target.checked); setImported(undefined) }} /> I am authorized to import this source</label>
      <div className="controls"><button disabled={!token || !authorized || !content || source.trim().length < 2 || ingest.busy} onClick={() => importData(true)}>Validate import</button>
        <button className="secondary" disabled={!token || !authorized || ingest.busy || !imported?.valid || !imported.dry_run} onClick={() => importData(false)}>Commit validated import</button></div>
      <Notice error>{ingest.error}</Notice>{imported && <Json value={imported} />}
      </div>
    </Panel>
  </div>
}
