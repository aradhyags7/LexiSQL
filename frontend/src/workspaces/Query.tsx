import { speechFactory } from './speech'
import type { SpeechSession } from './speech'
import { useRef, useState } from 'react'
import { Mic, Play, RotateCcw } from 'lucide-react'
import { api, csv, download } from '../api'
import { Json, Notice, Panel } from './shared'
import { useAction } from './useAction'

export type Samples = { category: string; queries: string[] }[]
type Plan = { intent: string; filters: { field: string; operator: string; value: unknown }[] }
type QueryResult = {
  success: boolean; status: string; question: string; summary: string; generated_sql: string
  parameters?: unknown[]; plan?: Plan; columns: string[]; rows: Record<string, unknown>[]
  error?: string; error_code?: string; row_count: number; total_latency_ms?: number; truncated?: boolean
  clarification?: { message: string; examples: string[] }
  retrieval?: { mode: string; selected_tables: string[]; glossary_matches: {
    term: string; definition: string; sql_snippet: string; score: number; provenance: object; evidence: object
  }[]; join_paths: unknown[]; schema_scores: object; embedding_status: string; retrieval_time_ms: number }
  generation?: { engine_used: string; calls: unknown[] }
  selected_relationships?: string[]; validation_checks?: string[]
  execution?: { execution_time_ms: number; query_plan: { steps: string[]; temporary_sorts: string[] } }
}

export function Query({ samples, visible, token }: { samples: Samples; visible: boolean; token: string }) {
  const [question, setQuestion] = useState('What is the total number of disposed cases?')
  const [model, setModel] = useState('auto')
  const [grounding, setGrounding] = useState('lexical')
  const [useContext, setUseContext] = useState(true)
  const [plan, setPlan] = useState<Plan>()
  const [result, setResult] = useState<QueryResult>()
  const [editedPlan, setEditedPlan] = useState('')
  const [sql, setSql] = useState('')
  const [sqlParams, setSqlParams] = useState('[]')
  const [filter, setFilter] = useState('')
  const [history, setHistory] = useState<string[]>([])
  const [speechNotice, setSpeechNotice] = useState('')
  const voice = useRef<SpeechSession | null>(null)
  const action = useAction()
  const query = (preview = false, text = question) => action.run(async () => {
    const data = await api<QueryResult>('/query', {
      question: text, model_choice: model, use_glossary: grounding !== 'schema',
      retrieval_mode: grounding === 'hybrid' ? 'hybrid' : 'lexical',
      previous_plan: useContext ? plan : undefined, preview,
    }, token)
    setResult(data); setSql(data.generated_sql); setSqlParams(JSON.stringify(data.parameters ?? []))
    setEditedPlan(data.plan ? JSON.stringify(data.plan, null, 2) : '')
    if (data.plan && (data.success || data.status === 'preview')) setPlan(data.plan)
    if (data.success && !data.plan) setPlan(undefined)
    setHistory((items) => [text, ...items.filter((item) => item !== text)].slice(0, 8))
  })
  const runPlan = () => action.run(async () => {
    const data = await api<QueryResult>('/query/plan', { plan: JSON.parse(editedPlan), question: result?.question ?? question }, token)
    setResult((previous) => ({ ...data, retrieval: data.retrieval ?? previous?.retrieval }))
    setSql(data.generated_sql); setSqlParams(JSON.stringify(data.parameters ?? []))
    if (data.success && data.plan) setPlan(data.plan)
  })
  const runSql = () => action.run(async () => {
    const data = await api<Omit<QueryResult, 'status' | 'generated_sql' | 'question'> &
      NonNullable<QueryResult['execution']>>('/execute-sql', { sql, parameters: JSON.parse(sqlParams) }, token)
    setResult({
      ...data, status: 'executed', generated_sql: sql, question: 'Reviewed SQL',
      execution: { execution_time_ms: data.execution_time_ms, query_plan: data.query_plan },
    })
    setPlan(undefined)
    setEditedPlan('')
  })
  function dictate() {
    if (voice.current) { voice.current.stop(); return }
    const Recognition = speechFactory()
    if (!Recognition) { setSpeechNotice('Speech recognition is unavailable in this browser.'); return }
    const recognition = new Recognition()
    recognition.lang = 'en-IN'
    recognition.onresult = (event) => {
      const text = Array.from(event.results).map((item) => item[0].transcript).join(' ')
      setQuestion(text)
    }
    recognition.onend = () => { voice.current = null; setSpeechNotice('') }
    recognition.onerror = (event) => { voice.current = null; setSpeechNotice(`Microphone: ${event.error}`) }
    try { recognition.start(); voice.current = recognition; setSpeechNotice('Listening…') }
    catch { setSpeechNotice('The browser could not start the microphone.') }
  }
  const rows = result?.rows.filter((row) => Object.values(row).some((value) =>
    String(value ?? '').toLowerCase().includes(filter.toLowerCase()))) ?? []
  return <div hidden={!visible} className="workspace">
    <header className="workspace-head"><div><h1>Query Intelligence</h1><p>Ask a question, review how it was interpreted, and inspect the records behind the answer.</p></div>
      <button className="secondary" onClick={() => { voice.current?.stop(); setPlan(undefined); setResult(undefined); setEditedPlan(''); setSql(''); setHistory([]) }}><RotateCcw size={16} /> Reset conversation</button></header>
    <div className="query-layout">
      <Panel title="Ask the database">
        <form onSubmit={(event) => { event.preventDefault(); void query() }} className="stack">
          <label htmlFor="question">Question</label>
          <textarea id="question" rows={3} maxLength={1000} value={question} onChange={(event) => setQuestion(event.target.value)}
            onKeyDown={(event) => { if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && !action.busy && question.trim().length > 1) { event.preventDefault(); void query() } }} />
          <div className="controls">
            <label>Engine <select value={model} onChange={(event) => setModel(event.target.value)}>
              <option value="auto">Automatic</option><option value="heuristic">Offline reference</option><option value="ollama">Ollama</option><option value="openai">OpenAI compatible</option><option value="gemini">Gemini</option>
            </select></label>
            <label>Grounding <select value={grounding} onChange={(event) => setGrounding(event.target.value)}>
              <option value="lexical">Legal glossary</option><option value="hybrid">Hybrid glossary</option><option value="schema">Schema only</option>
            </select></label>
            <label className="check"><input type="checkbox" checked={useContext} onChange={(event) => setUseContext(event.target.checked)} /> Use previous plan</label>
          </div>
          <div className="controls"><button disabled={action.busy || question.trim().length < 2}><Play size={15} /> {action.busy ? 'Working…' : 'Run query'}</button>
            <button className="secondary" type="button" disabled={action.busy || question.trim().length < 2} onClick={() => void query(true)}>Preview plan</button>
            <button className="secondary" type="button" onClick={dictate}><Mic size={15} /> Dictate</button></div>
        </form>
        <Notice>{speechNotice}</Notice><Notice error>{action.error}</Notice>
        {result?.clarification && <div className="stack"><Notice>{result.clarification.message}</Notice>
          {result.clarification.examples.length > 0 && <small>Use these examples to refine your question.</small>}
          <div className="controls">{result.clarification.examples.map((option) => <button className="secondary" key={option}
            onClick={() => setQuestion(!option.startsWith('filed ') ? option : `${result.question.replace(/\b(old|recent|recently|this year|last year|last month)\b/gi, '').replace(/\?$/, '').replace(/\s+/g, ' ').trim()} ${option}`)}>{option}</button>)}</div></div>}
      </Panel>
      <div className="stack">
        <Panel title="Active constraints">
          {plan ? <><p className="muted">{plan.intent.replaceAll('_', ' ')}</p><ul className="constraint-list">
            {plan.filters.map((item, index) => <li key={index}><code>{item.field}</code> {item.operator} {String(item.value ?? 'NULL')}</li>)}</ul>
            {!plan.filters.length && <p className="muted">No filters</p>}</> : <p className="muted">Run or preview a supported question to start a conversation.</p>}
        </Panel>
        <Panel title="Sample questions">
          <select aria-label="Choose a sample question" value="" onChange={(event) => setQuestion(event.target.value)}>
            <option value="">Choose an example</option>
            {samples.map((group) => <optgroup label={group.category} key={group.category}>
              {group.queries.map((example) => <option key={example} value={example}>{example}</option>)}</optgroup>)}
          </select>
          {!!history.length && <details><summary>Recent questions</summary><ul className="plain-list">{history.map((item) =>
            <li key={item}><button className="text-button" onClick={() => setQuestion(item)}>{item}</button></li>)}</ul></details>}
        </Panel>
      </div>
    </div>
    {result && <div className="stack">
      <Panel title={result.status === 'preview' ? 'Interpreted plan' : 'Query result'}
        action={result.generation && <span className="tag">{result.generation.engine_used}</span>}>
        <Notice error={!!result.error}>{result.summary}</Notice>
        {result.error_code && <small>{result.error_code.replaceAll('_', ' ')}</small>}
        {result.success && <div className="stack">
          <div className="toolbar"><div><strong>{result.row_count.toLocaleString()} rows</strong>
            {result.execution && <span className="muted"> · {result.execution.execution_time_ms} ms SQLite</span>}
            {result.truncated && <span className="muted"> · result capped</span>}</div>
            <div className="controls"><input aria-label="Filter returned rows" placeholder="Filter results" value={filter} onChange={(event) => setFilter(event.target.value)} />
              <button className="secondary" onClick={() => download('lexisql-results.csv', csv(result.columns, rows.map((row) => result.columns.map((column) => row[column]))), 'text/csv')}>Export CSV</button></div></div>
          <div className="table-scroll"><table><thead><tr>{result.columns.map((column, index) => <th key={index}>{column}</th>)}</tr></thead>
            <tbody>{rows.map((row, index) => <tr key={index}>{result.columns.map((column, position) =>
              <td key={position}>{row[column] == null ? <span className="muted">NULL</span> : String(row[column])}</td>)}</tr>)}</tbody></table></div>
        </div>}
      </Panel>
      <div className="two-column">
        <Panel title="SQL and approved constraints">
          <div className="stack"><label htmlFor="sql">SQLite statement</label><textarea id="sql" className="code-input" rows={8} value={sql} onChange={(event) => setSql(event.target.value)} />
            <label htmlFor="params">Parameters (JSON array)</label><input id="params" className="code-input" value={sqlParams} onChange={(event) => setSqlParams(event.target.value)} />
            <div className="controls"><button className="secondary" disabled={action.busy || !sql} onClick={() => void runSql()}>Run SQL</button>
              <button className="secondary" disabled={!sql} onClick={() => void action.run(async () => { await navigator.clipboard.writeText(sql) })}>Copy SQL</button></div>
            {editedPlan && <details open={result.status === 'preview'}><summary>Edit and execute plan</summary>
              <textarea className="code-input" aria-label="Structured query plan" rows={13} value={editedPlan} onChange={(event) => setEditedPlan(event.target.value)} />
              <button disabled={action.busy} onClick={() => void runPlan()}>Execute reviewed plan</button></details>}
          </div>
        </Panel>
        <Panel title="Evidence and diagnostics">
          {result.retrieval && <><p>{result.retrieval.selected_tables.join(', ')} <span className="muted">· {result.retrieval.retrieval_time_ms} ms retrieval</span></p>
            <p className="muted">Embeddings: {result.retrieval.embedding_status.replaceAll('_', ' ')}</p>
            <details><summary>Schema scores and join paths</summary><Json value={{ scores: result.retrieval.schema_scores, paths: result.retrieval.join_paths }} /></details>
            {result.retrieval.glossary_matches.map((match) => <details key={match.term}><summary>{match.term} · {match.score}</summary>
              <p>{match.definition}</p><Json value={{ mapping: match.sql_snippet, evidence: match.evidence, source: match.provenance }} /></details>)}</>}
          {!!result.selected_relationships?.length && <><h3>Selected foreign keys</h3><Json value={result.selected_relationships} /></>}
          {!!result.validation_checks?.length && <p className="muted">{result.validation_checks.join(' · ')}</p>}
          {result.execution?.query_plan && <details open><summary>SQLite execution plan</summary><pre>{result.execution.query_plan.steps.join('\n')}</pre></details>}
        </Panel>
      </div>
    </div>}
  </div>
}
