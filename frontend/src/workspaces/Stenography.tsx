import { useEffect, useRef, useState } from 'react'
import { api } from '../api'
import { speechFactory } from './speech'
import type { SpeechSession } from './speech'
import { Json, Notice, Panel } from './shared'
import { useAction } from './useAction'

type Draft = {
  case_identifier?: string | null; judge_id?: number | null; hearing_date?: string | null
  next_hearing_date?: string | null; order_type?: string | null; directions?: string | null
  relief_granted?: boolean | null; parties?: string[]; statutory_references?: string[]
}
type Entry = { draft_id: number; submitter: string; submitted_at: string; state: string; order_id?: number; payload: Draft; transcript: string }
const ORDER_TYPES = ['FINAL_JUDGMENT', 'INTERIM_STAY', 'BAIL_ORDER', 'DIRECTION', 'PROCEDURAL']

export function Stenography({ token }: { token: string }) {
  const [transcript, setTranscript] = useState('')
  const [seconds, setSeconds] = useState(0)
  const [spokenWords, setSpokenWords] = useState(0)
  const [recording, setRecording] = useState(false)
  const [voiceNotice, setVoiceNotice] = useState('')
  const [draft, setDraft] = useState<Draft>()
  const [evidence, setEvidence] = useState<object>()
  const [warning, setWarning] = useState('')
  const [drafts, setDrafts] = useState<Entry[]>([])
  const [notice, setNotice] = useState('')
  const [confirmed, setConfirmed] = useState<number>()
  const [mode, setMode] = useState<'draft' | 'review'>('draft')
  const recognition = useRef<SpeechSession | null>(null)
  const action = useAction()
  const lookup = useAction()
  useEffect(() => () => { recognition.current?.stop() }, [])
  const refresh = async () => setDrafts((await api<{ drafts: Entry[] }>('/stenography/drafts', undefined, token)).drafts)
  function microphone() {
    if (recognition.current) { recognition.current.stop(); return }
    const Recognition = speechFactory()
    if (!Recognition) { setVoiceNotice('This browser does not support speech recognition. You can paste a transcript.'); return }
    const session = new Recognition()
    session.lang = 'en-IN'; session.continuous = true; session.interimResults = false
    const started = performance.now()
    const prefix = transcript.trim()
    setVoiceNotice(''); setSeconds(0); setSpokenWords(0)
    session.onresult = (event) => {
      const final = Array.from(event.results).filter((item) => item.isFinal).map((item) => item[0].transcript).join(' ').trim()
      setTranscript([prefix, final].filter(Boolean).join('\n'))
      setDraft(undefined)
      setSpokenWords(final ? final.split(/\s+/).length : 0)
    }
    session.onerror = (event) => setVoiceNotice(`Microphone: ${event.error}`)
    session.onend = () => {
      setSeconds((performance.now() - started) / 1000); setRecording(false); recognition.current = null
    }
    try { session.start(); recognition.current = session; setRecording(true) }
    catch { setVoiceNotice('The browser could not start the microphone.') }
  }
  const update = <Key extends keyof Draft>(field: Key, value: Draft[Key]) => setDraft((previous) => ({ ...previous, [field]: value }))
  return <div className="workspace"><header className="workspace-head"><div><h1>Stenography Studio</h1><p>Draft a structured order from a transcript and send it to a separate reviewer for approval.</p></div></header>
    {!token && <Notice>Enter a stenographer or reviewer token under Access for protected actions.</Notice>}
    <div className="controls tabs">
      <button className={mode === 'draft' ? 'selected' : 'secondary'} onClick={() => setMode('draft')}>Draft order</button>
      <button className={mode === 'review' ? 'selected' : 'secondary'} onClick={() => { setMode('review'); setDrafts([]); setConfirmed(undefined); if (token) void lookup.run(refresh) }}>Review and history</button>
    </div>
    {mode === 'draft' ? <>
      <Panel title="Transcript"><div className="stack">
        <div className="controls"><button className="secondary" onClick={microphone}>{recording ? 'Stop microphone' : 'Start microphone'}</button>
          {seconds > 0 && <span className="muted">{spokenWords} recognized words in {seconds.toFixed(1)} seconds</span>}</div>
        <Notice>{voiceNotice}</Notice>
        <label>Transcript<textarea rows={8} maxLength={30000} value={transcript} placeholder="Case number …; Hearing date: YYYY-MM-DD; Order type: …; Directions: …" onChange={(event) => {
          setTranscript(event.target.value); setDraft(undefined); setNotice('')
        }} /></label>
        <div className="controls"><button disabled={!token || transcript.trim().length < 10 || recording || action.busy}
          onClick={() => void action.run(async () => {
            const parsed = await api<{ draft: Draft; evidence: object; warning?: string }>('/stenography/extract', { text: transcript }, token)
            setDraft(parsed.draft); setEvidence(parsed.evidence); setWarning(parsed.warning ?? ''); setNotice('')
          })}>Extract draft</button></div>
      </div></Panel>
      {draft && <Panel title="Verify extracted fields"><div className="stack">
        <Notice>{warning}</Notice>
        <div className="form-grid">
          <label>Case number or CNR<input value={draft.case_identifier ?? ''} onChange={(event) => update('case_identifier', event.target.value)} /></label>
          <label>Judge ID<input type="number" min="1" value={draft.judge_id ?? ''} onChange={(event) => update('judge_id', event.target.value ? Number(event.target.value) : null)} /></label>
          <label>Hearing date<input type="date" value={draft.hearing_date ?? ''} onChange={(event) => update('hearing_date', event.target.value || null)} /></label>
          <label>Next hearing<input type="date" value={draft.next_hearing_date ?? ''} onChange={(event) => update('next_hearing_date', event.target.value || null)} /></label>
          <label>Order type<select value={draft.order_type ?? ''} onChange={(event) => update('order_type', event.target.value || null)}>
            <option value="">Unknown</option>{ORDER_TYPES.map((item) => <option key={item}>{item}</option>)}</select></label>
          <label>Relief<select value={draft.relief_granted == null ? '' : String(draft.relief_granted)} onChange={(event) => update('relief_granted', event.target.value ? event.target.value === 'true' : null)}>
            <option value="">Unknown</option><option value="true">Granted</option><option value="false">Denied</option></select></label>
          <label>Parties (comma-separated)<input value={draft.parties?.join(',') ?? ''} onChange={(event) => update('parties', event.target.value.split(','))} /></label>
          <label>Statutory references (comma-separated)<input value={draft.statutory_references?.join(',') ?? ''} onChange={(event) => update('statutory_references', event.target.value.split(','))} /></label>
        </div>
        <label>Verified directions<textarea rows={4} value={draft.directions ?? ''} onChange={(event) => update('directions', event.target.value || null)} /></label>
        <details><summary>Transcript evidence</summary><Json value={evidence} /></details>
        <div><button disabled={!token || action.busy} onClick={() => void action.run(async () => {
          const data = await api<{ draft_id: number }>('/stenography/drafts', { draft, transcript: { text: transcript } }, token)
          setNotice(`Draft ${data.draft_id} sent for review.`); setDraft(undefined)
        })}>Submit for review</button></div>
      </div></Panel>}
    </> : <Panel title="Approval history" action={<button className="secondary" disabled={!token || lookup.busy} onClick={() => void lookup.run(refresh)}>Refresh</button>}>
      <Notice error>{lookup.error}</Notice><Notice>{!drafts.length && token ? 'No drafts loaded.' : ''}</Notice>
      {drafts.map((entry) => <details key={entry.draft_id}><summary>Draft {entry.draft_id} · {entry.state} · {entry.submitted_at}</summary>
        <div className="two-column"><pre>{entry.transcript}</pre><Json value={entry.payload} /></div>
        {entry.state === 'pending' ? <div className="controls">
          <label className="check"><input type="checkbox" checked={confirmed === entry.draft_id} onChange={(event) => setConfirmed(event.target.checked ? entry.draft_id : undefined)} /> I verified this order against the transcript</label>
          <button disabled={confirmed !== entry.draft_id || action.busy} onClick={() => void action.run(async () => {
            const approved = await api<{ order_id: number }>(`/stenography/drafts/${entry.draft_id}/approve`, { confirmed: true }, token)
            setNotice(`Order ${approved.order_id} approved and recorded.`); setConfirmed(undefined); await refresh()
          })}>Approve order</button>
        </div> : <p>Order {entry.order_id}</p>}
      </details>)}
    </Panel>}
    <Notice>{notice}</Notice><Notice error>{action.error}</Notice>
  </div>
}
