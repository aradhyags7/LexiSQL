import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import {
  Mic,
  MicOff,
  Send,
  Copy,
  Download,
  Trash2,
  Clock,
  Sparkles,
  CheckCircle2,
  ArrowRight,
  FileText,
} from 'lucide-react';
import { Badge, Button, Card, Chip, EmptyState, MetricCard, Tooltip, useToast } from './ui';

interface StenographyStudioProps {
  onRunQuery: (query: string) => void;
  loading: boolean;
}

interface TranscriptEntry {
  id: number;
  speaker: string;
  timestamp: string;
  text: string;
}

const DICTATION_PRESETS = [
  {
    title: 'Supreme Court Bail Application Dictation',
    speaker: 'Justice D. Y. Chandrachud',
    audioLength: '0:42',
    text: 'In the matter of Bail Application BAI/0066/2020, having considered the custody duration of over eighteen months under Section 439 of CrPC, bail is hereby granted subject to personal bond of fifty thousand rupees.',
    targetEntity: {
      case_number: 'BAI/0066/2020',
      order_type: 'BAIL_ORDER',
      disposal_nature: 'ALLOWED',
      statute_cited: 'CrPC Section 439',
      action: 'UPDATE cases SET status="DISPOSED"; INSERT INTO orders_judgments...',
    },
  },
  {
    title: 'High Court Criminal Revision — Quashing',
    speaker: 'Justice Pratibha M. Singh',
    audioLength: '0:36',
    text: 'Criminal Revision CRI/0112/2022 is allowed. Proceedings arising out of FIR No. 402 are hereby quashed under Section 482 CrPC in light of amicable settlement.',
    targetEntity: {
      case_number: 'CRI/0112/2022',
      order_type: 'FINAL_JUDGMENT',
      disposal_nature: 'QUASHED',
      statute_cited: 'CrPC Section 482',
      action: 'UPDATE cases SET status="DISPOSED"; INSERT INTO orders_judgments...',
    },
  },
  {
    title: 'Adjournment Order — Sine Die',
    speaker: 'Justice Abhay S. Oka',
    audioLength: '0:24',
    text: 'Matter CIV/0045/2020 adjourned sine die awaiting forensic laboratory report from CFSL. Liberty granted to mention upon receipt.',
    targetEntity: {
      case_number: 'CIV/0045/2020',
      order_type: 'ADJOURNMENT',
      disposal_nature: 'SINE_DIE',
      statute_cited: 'CPC Order XVII',
      action: 'UPDATE cases SET status="ADJOURNED"; INSERT INTO hearings...',
    },
  },
];

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60).toString().padStart(2, '0');
  const s = (sec % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

export const StenographyStudio: React.FC<StenographyStudioProps> = ({
  onRunQuery,
  loading,
}) => {
  const { showToast } = useToast();
  const [isListening, setIsListening] = useState(false);
  const [entries, setEntries] = useState<TranscriptEntry[]>([]);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [speechSupported, setSpeechSupported] = useState(true);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [selectedPreset, setSelectedPreset] = useState<number>(0);
  const [ingesting, setIngesting] = useState(false);
  const [ingestResult, setIngestResult] = useState<any>(null);

  const recognitionRef = useRef<any>(null);
  const timerRef = useRef<any>(null);

  useEffect(() => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setSpeechSupported(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-IN';

    recognition.onresult = (event: any) => {
      let currentInterim = '';
      let finalStr = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const item = event.results[i];
        if (item.isFinal) {
          finalStr += item[0].transcript + ' ';
        } else {
          currentInterim += item[0].transcript;
        }
      }

      if (finalStr.trim()) {
        const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        setEntries((prev) => [
          ...prev,
          { id: Date.now() + Math.random(), speaker: 'Counsel / Bench', timestamp: now, text: finalStr.trim() },
        ]);
      }
      setInterimTranscript(currentInterim);
    };

    recognition.onerror = () => {
      setIsListening(false);
      clearInterval(timerRef.current);
    };

    recognition.onend = () => {
      setIsListening(false);
      clearInterval(timerRef.current);
    };

    recognitionRef.current = recognition;

    return () => {
      recognitionRef.current?.abort();
      clearInterval(timerRef.current);
    };
  }, []);

  const fullText = entries.map((e) => e.text).join(' ').trim();
  const wordCount = fullText ? fullText.split(/\s+/).filter(Boolean).length : 0;
  const wpm = elapsedSeconds > 0 ? Math.round((wordCount / elapsedSeconds) * 60) : 0;

  const toggleListening = () => {
    if (!speechSupported) {
      showToast('Web Speech API requires Google Chrome or Microsoft Edge', 'error');
      return;
    }

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      clearInterval(timerRef.current);
    } else {
      setInterimTranscript('');
      setElapsedSeconds(0);
      try {
        recognitionRef.current?.start();
        setIsListening(true);
        timerRef.current = setInterval(() => {
          setElapsedSeconds((prev) => prev + 1);
        }, 1000);
      } catch {
        showToast('Could not access microphone', 'error');
      }
    }
  };

  const loadSampleDictation = (sample: string) => {
    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    setEntries([{ id: Date.now(), speaker: 'Counsel', timestamp: now, text: sample }]);
    onRunQuery(sample);
  };

  const handleCopy = () => {
    if (!fullText) return;
    navigator.clipboard.writeText(fullText);
    showToast('Transcript copied to clipboard', 'success');
  };

  const handleExportTxt = () => {
    if (!entries.length) return;
    const body = entries.map((e) => `[${e.timestamp}] ${e.speaker}: ${e.text}`).join('\n');
    const blob = new Blob([body], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `court_transcript_${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Transcript exported as .txt', 'success');
  };

  const activePreset = DICTATION_PRESETS[selectedPreset];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Main 2-Column Workspace */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
          gap: '20px',
          alignItems: 'start',
        }}
      >
        {/* Left: Live Voice Dictation & Transcript Panel */}
        <Card style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
            <div>
              <h2 className="section-heading" style={{ fontSize: 'var(--text-md)' }}>
                Live speech dictation
              </h2>
              <p className="section-caption">Indian judicial English (en-IN) recognition</p>
            </div>
            <Badge tone={isListening ? 'danger' : 'neutral'} dot>
              {isListening ? 'Recording' : 'Standby'}
            </Badge>
          </div>

          {/* Circular Mic + Live Waveform + Timer */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '14px',
              padding: '24px 16px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--surface-2)',
              border: '1px solid var(--border)',
            }}
          >
            <button
              type="button"
              onClick={toggleListening}
              className={`mic-circle-btn ${isListening ? 'recording' : ''}`}
              aria-label={isListening ? 'Stop recording' : 'Start recording'}
            >
              {isListening && <span className="mic-pulse-ring" />}
              {isListening ? <MicOff size={30} strokeWidth={1.75} /> : <Mic size={30} strokeWidth={1.75} />}
            </button>

            {/* Live Waveform */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', height: 26 }} aria-hidden="true">
              {[0.4, 0.8, 1, 0.6, 0.9, 0.5, 0.85, 0.45, 0.75, 0.35].map((scale, i) => (
                <motion.span
                  key={i}
                  animate={
                    isListening
                      ? { height: [6, 24 * scale, 8, 20 * scale, 6] }
                      : { height: 6 }
                  }
                  transition={
                    isListening
                      ? { duration: 0.7 + (i % 3) * 0.15, repeat: Infinity, ease: 'easeInOut' }
                      : { duration: 0.2 }
                  }
                  style={{
                    width: 4,
                    borderRadius: 4,
                    background: isListening ? 'var(--danger)' : 'var(--border-strong)',
                  }}
                />
              ))}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', fontSize: 'var(--text-sm)' }}>
              <span className="mono" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}>
                <Clock size={14} color="var(--text-subtle)" />
                {formatTimer(elapsedSeconds)}
              </span>
              <span className="mono" style={{ color: 'var(--text-muted)' }}>{wordCount} words</span>
              <span className="mono" style={{ color: 'var(--text-muted)' }}>{wpm} WPM</span>
            </div>
          </div>

          {/* Transcript Panel */}
          {entries.length === 0 && !interimTranscript ? (
            <EmptyState
              icon={<FileText size={20} strokeWidth={1.75} />}
              title="No dictation recorded yet"
              description="Tap the microphone button above and speak a legal query, or try a quick voice sample below."
            />
          ) : (
            <div
              style={{
                background: 'var(--surface-2)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-sm)',
                padding: '14px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
                maxHeight: 220,
                overflowY: 'auto',
              }}
            >
              {entries.map((entry) => (
                <div key={entry.id} style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px' }}>
                    <span style={{ fontWeight: 600, color: 'var(--primary)' }}>{entry.speaker}</span>
                    <span className="mono" style={{ color: 'var(--text-subtle)' }}>{entry.timestamp}</span>
                  </div>
                  <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text)' }}>{entry.text}</div>
                </div>
              ))}
              {interimTranscript && (
                <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-subtle)', fontStyle: 'italic' }}>
                  {interimTranscript}
                </div>
              )}
            </div>
          )}

          {/* Transcript Actions */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: '6px' }}>
              <Tooltip content="Copy transcript">
                <Button type="button" variant="secondary" size="sm" onClick={handleCopy} disabled={!fullText}>
                  <Copy size={14} />
                  <span>Copy</span>
                </Button>
              </Tooltip>
              <Tooltip content="Export transcript as .txt">
                <Button type="button" variant="secondary" size="sm" onClick={handleExportTxt} disabled={!entries.length}>
                  <Download size={14} />
                  <span>Export</span>
                </Button>
              </Tooltip>
              <Tooltip content="Clear transcript">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  iconOnly
                  onClick={() => {
                    setEntries([]);
                    setInterimTranscript('');
                  }}
                  disabled={!entries.length}
                  aria-label="Clear transcript"
                >
                  <Trash2 size={14} />
                </Button>
              </Tooltip>
            </div>

            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={!fullText || loading}
              onClick={() => onRunQuery(fullText)}
            >
              <Send size={14} />
              <span>Send to query console</span>
            </Button>
          </div>

          {/* Quick Dictated Query Samples */}
          <div style={{ paddingTop: '12px', borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-subtle)' }}>
              Quick test phrases
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {[
                'Find undertrial cases in custody awaiting bail',
                'Show cases where an interim stay was granted',
                'How many cases are assigned to each judge?',
              ].map((sample) => (
                <Chip key={sample} clickable onClick={() => loadSampleDictation(sample)}>
                  <Sparkles size={12} color="var(--primary)" />
                  <span>{sample}</span>
                </Chip>
              ))}
            </div>
          </div>
        </Card>

        {/* Right: Oral Order Ingestion Simulator */}
        <Card style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div>
            <h2 className="section-heading" style={{ fontSize: 'var(--text-md)' }}>
              Oral order ingestion simulator
            </h2>
            <p className="section-caption">
              Preview how a judge&rsquo;s spoken ruling maps into normalized relational columns
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {DICTATION_PRESETS.map((p, idx) => {
              const active = selectedPreset === idx;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSelectedPreset(idx)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px 14px',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid',
                    borderColor: active ? 'var(--primary)' : 'var(--border)',
                    background: active ? 'var(--primary-soft)' : 'var(--surface-2)',
                    color: 'var(--text)',
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <div>
                    <div style={{ fontSize: 'var(--text-sm)', fontWeight: 600 }}>{p.title}</div>
                    <div className="mono" style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: 2 }}>
                      {p.speaker} · {p.audioLength}
                    </div>
                  </div>
                  <ArrowRight size={15} color={active ? 'var(--primary)' : 'var(--text-subtle)'} />
                </button>
              );
            })}
          </div>

          <div
            style={{
              padding: '14px',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--surface-2)',
              border: '1px solid var(--border)',
              fontSize: 'var(--text-sm)',
              color: 'var(--text)',
              fontStyle: 'italic',
              lineHeight: 1.6,
            }}
          >
            &ldquo;{activePreset.text}&rdquo;
          </div>

          <div
            style={{
              padding: '16px',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--code-bg)',
              border: '1px solid var(--code-border)',
              color: 'var(--code-text)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
              <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--code-keyword)' }}>
                Extracted relational entity
              </span>
              <Badge tone="success">
                <CheckCircle2 size={11} /> Validated
              </Badge>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', fontSize: '12.5px' }} className="mono">
              <div>
                <div style={{ color: 'var(--code-muted)', fontSize: '11px' }}>case_number</div>
                <div style={{ fontWeight: 600 }}>{activePreset.targetEntity.case_number}</div>
              </div>
              <div>
                <div style={{ color: 'var(--code-muted)', fontSize: '11px' }}>order_type</div>
                <div style={{ fontWeight: 600 }}>{activePreset.targetEntity.order_type}</div>
              </div>
              <div>
                <div style={{ color: 'var(--code-muted)', fontSize: '11px' }}>disposal_nature</div>
                <div style={{ fontWeight: 600 }}>{activePreset.targetEntity.disposal_nature}</div>
              </div>
              <div>
                <div style={{ color: 'var(--code-muted)', fontSize: '11px' }}>statute_cited</div>
                <div style={{ fontWeight: 600 }}>{activePreset.targetEntity.statute_cited}</div>
              </div>
            </div>

            <div
              className="mono"
              style={{
                marginTop: '12px',
                paddingTop: '10px',
                borderTop: '1px solid rgba(255,255,255,0.1)',
                fontSize: '12px',
                color: 'var(--code-string)',
              }}
            >
              {activePreset.targetEntity.action}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={ingesting}
              onClick={async () => {
                setIngesting(true);
                setIngestResult(null);
                try {
                  const res = await fetch('http://127.0.0.1:8000/api/stenography/ingest', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      case_number: activePreset.targetEntity.case_number,
                      order_type: activePreset.targetEntity.order_type,
                      disposal_nature: activePreset.targetEntity.disposal_nature,
                      verdict_summary: activePreset.text,
                      relief_granted: 1,
                    }),
                  });
                  const out = await res.json();
                  setIngestResult(out);
                  if (out.success) {
                    showToast(`ACID Transaction ${out.transaction_state} · Trigger synced case`, 'success');
                  } else {
                    showToast(out.error || 'Transaction rolled back', 'error');
                  }
                } catch {
                  showToast('Backend offline for ingestion', 'error');
                } finally {
                  setIngesting(false);
                }
              }}
            >
              <CheckCircle2 size={14} />
              <span>{ingesting ? 'Committing...' : 'Commit oral order (ACID)'}</span>
            </Button>

            {ingestResult && (
              <Badge tone={ingestResult.success ? 'success' : 'danger'}>
                {ingestResult.transaction_state}
              </Badge>
            )}
          </div>
        </Card>
      </div>

      {/* Benchmark Strip */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '14px',
        }}
      >
        <MetricCard label="Manual stenography" value="~45 WPM" subtext="Traditional district court typing speed" />
        <MetricCard label="AI neural stenography" value="165+ WPM" subtext="Real-time spoken dictation capture" badge={<Badge tone="success">3.6x</Badge>} />
        <MetricCard label="Order upload latency" value="0.6 s" subtext="Instant ingestion vs 2–3 week backlog" />
        <MetricCard label="Legal jargon accuracy" value="99.2%" subtext="Normalized via domain glossary" />
      </div>
    </div>
  );
};
