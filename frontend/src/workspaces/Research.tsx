import { useEffect, useState } from 'react'
import { api, csv, download } from '../api'
import { Json, Notice, Panel } from './shared'
import { useAction } from './useAction'

const CONDITIONS = ['B0', 'B1', 'B2', 'B3', 'B4', 'B5', 'offline']
const LABELS = ['Complete schema', 'Retrieved schema', 'Lexical grounding', 'Hybrid grounding',
  'Structured plan', 'Validation and correction', 'Offline reference']
type Outcome = {
  id: string; expected: string; question: string; sql: string; correct: boolean; outcome: string
  latency_ms: number; model_calls: number; retrieval_ms: number
}
type Summary = { accuracy: number | null; accuracy_ci_95: number[] | null; scored: number; median_ms: number;
  p95_ms: number; model_calls: number; input_tokens_recorded: number; output_tokens_recorded: number;
  calls_with_usage: number; provider_unavailable: number; retrieval_overhead_ms: number | null }
type Report = { models: string[]; provider: string; conditions: Record<string, { summary: Summary; rows: Outcome[] }> }

export function Research({ token }: { token: string }) {
  const [provider, setProvider] = useState('ollama')
  const [conditions, setConditions] = useState(CONDITIONS.slice(0, 6))
  const [split, setSplit] = useState('development')
  const [limit, setLimit] = useState(3)
  const [corpus, setCorpus] = useState<Record<string, number>>({})
  const [datasets, setDatasets] = useState<string[]>([])
  const [snapshot, setSnapshot] = useState('')
  const [overviewError, setOverviewError] = useState('')
  const [report, setReport] = useState<Report>()
  const [selected, setSelected] = useState('')
  const action = useAction()
  useEffect(() => {
    void Promise.all([api<{ counts: Record<string, number> }>('/research/corpus'), api<{ files: string[] }>('/datasets')])
      .then(([data, storage]) => { setCorpus(data.counts); setDatasets(storage.files) })
      .catch((error: Error) => setOverviewError(error.message))
  }, [])
  const rows = report?.conditions[selected]?.rows ?? []
  const run = () => action.run(async () => {
    const result = await api<Report>('/research/experiments', {
      provider, conditions, split, limit, datasets: snapshot ? [snapshot] : [],
    }, token)
    setReport(result); setSelected(Object.keys(result.conditions)[0])
  })
  return <div className="workspace">
    <header className="workspace-head"><div><h1>Research Laboratory</h1><p>Compare grounding conditions with fixed model settings and database snapshots.</p></div></header>
    <Panel title="Experiment configuration">
      <form className="stack" onSubmit={(event) => { event.preventDefault(); void run() }}>
        <div className="controls">
          <label>Model provider <select value={provider} onChange={(event) => setProvider(event.target.value)}>
            <option value="ollama">Ollama</option><option value="openai">OpenAI compatible</option><option value="gemini">Gemini</option></select></label>
          <label>Evaluation split <select value={split} onChange={(event) => setSplit(event.target.value)}>
            <option value="development">Development ({corpus.development ?? '…'})</option>
            <option value="candidate">Candidate ({corpus.candidate ?? '…'})</option></select></label>
          <label>Questions <input type="number" min="1" max="22" required value={limit} onChange={(event) => setLimit(Number(event.target.value))} /></label>
          <label>Second snapshot <select value={snapshot} onChange={(event) => setSnapshot(event.target.value)}>
            <option value="">None</option>{datasets.map((dataset) => <option key={dataset}>{dataset}</option>)}</select></label>
        </div>
        <fieldset><legend>Conditions</legend><div className="options-grid">{CONDITIONS.map((name, index) =>
          <label key={name} className="check"><input type="checkbox" checked={conditions.includes(name)}
            onChange={(event) => setConditions((previous) => event.target.checked ? [...previous, name] : previous.filter((item) => item !== name))} />
            <strong>{name}</strong> {LABELS[index]}</label>)}</div></fieldset>
        <p className="muted">Candidate questions are awaiting independent review. The offline reference uses rules and is reported separately.</p>
        <div><button disabled={action.busy || !conditions.length || !token}>{action.busy ? 'Running experiment…' : 'Run experiment'}</button></div>
      </form>
      {!token && <Notice>Enter a researcher or administrator token under Access.</Notice>}
      <Notice error>{action.error || overviewError}</Notice>
    </Panel>
    {report && <>
      <Panel title="Condition results" action={<div className="controls">
        <button className="secondary" onClick={() => download('lexisql-experiment.json', JSON.stringify(report, null, 2), 'application/json')}>JSON</button>
        <button className="secondary" onClick={() => download('lexisql-experiment.csv', csv(
          ['Condition', 'ID', 'Expected', 'Outcome', 'Correct', 'Latency ms', 'Retrieval ms', 'Model calls', 'Question', 'SQL'],
          Object.entries(report.conditions).flatMap(([name, value]) => value.rows.map((row) =>
            [name, row.id, row.expected, row.outcome, row.correct, row.latency_ms, row.retrieval_ms, row.model_calls, row.question, row.sql])),
        ), 'text/csv')}>CSV</button></div>}>
        <p className="muted">{report.models.join(', ') || 'No live model response recorded'}</p>
        <div className="table-scroll"><table><thead><tr><th>Condition</th><th>Accuracy</th><th>95% interval</th><th>Scored</th><th>Median / P95</th><th>Model calls</th><th>Tokens recorded</th></tr></thead>
          <tbody>{Object.entries(report.conditions).map(([name, { summary }]) => <tr key={name}>
            <td><button className="text-button" onClick={() => setSelected(name)}>{name}</button></td>
            <td>{summary.accuracy == null ? '—' : <div className="accuracy"><progress max="1" value={summary.accuracy} /> {(summary.accuracy * 100).toFixed(1)}%</div>}</td>
            <td>{summary.accuracy_ci_95?.map((value) => `${(100 * value).toFixed(1)}%`).join('–') || '—'}</td>
            <td>{summary.scored}{summary.provider_unavailable > 0 && ` · ${summary.provider_unavailable} unavailable`}</td>
            <td>{summary.median_ms ?? '—'} / {summary.p95_ms ?? '—'} ms</td><td>{summary.model_calls}</td>
            <td>{summary.calls_with_usage ? summary.input_tokens_recorded + summary.output_tokens_recorded : '—'}</td>
          </tr>)}</tbody></table></div>
      </Panel>
      <Panel title="Failure analysis" action={<select aria-label="Condition to inspect" value={selected} onChange={(event) => setSelected(event.target.value)}>
        {Object.keys(report.conditions).map((name) => <option key={name}>{name}</option>)}</select>}>
        {rows.map((row) => <details key={row.id}><summary>{row.correct ? 'Matched' : row.outcome.replaceAll('_', ' ')} · {row.question}</summary>
          <Json value={row} /></details>)}
        {report.conditions[selected] && <details><summary>All condition metrics</summary><Json value={report.conditions[selected].summary} /></details>}
      </Panel>
    </>}
  </div>
}
