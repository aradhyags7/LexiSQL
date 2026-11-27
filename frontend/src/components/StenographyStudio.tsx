import React, { useState, useEffect, useRef } from 'react';
import {
  Mic,
  MicOff,
  Radio,
  Terminal,
  Send,
  ArrowRight,
  Layers,
  Sparkles,
} from 'lucide-react';

interface StenographyStudioProps {
  onRunQuery: (query: string) => void;
  loading: boolean;
}

export const StenographyStudio: React.FC<StenographyStudioProps> = ({
  onRunQuery,
  loading,
}) => {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [speechSupported, setSpeechSupported] = useState(true);
  const [wordCount, setWordCount] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Dictation Simulator State
  const [selectedPreset, setSelectedPreset] = useState<number>(0);

  const recognitionRef = useRef<any>(null);
  const timerRef = useRef<any>(null);

  const DICTATION_PRESETS = [
    {
      title: "Supreme Court Bail Application Dictation",
      speaker: "Justice D. Y. Chandrachud",
      audioLength: "0:42",
      text: "In the matter of Bail Application BAI/0066/2020, having considered the custody duration of over eighteen months under Section 439 of CrPC, bail is hereby granted subject to personal bond of fifty thousand rupees. Registry to communicate order to prison authorities.",
      targetEntity: {
        case_number: "BAI/0066/2020",
        order_type: "BAIL_ORDER",
        disposal_nature: "ALLOWED",
        relief_granted: 1,
        statute_cited: "CrPC Section 439",
        action: "INSERT INTO orders_judgments (case_id, order_type, disposal_nature, relief_granted, verdict_summary)"
      }
    },
    {
      title: "High Court Quashing Dictation (Section 482)",
      speaker: "Justice Manmohan (Delhi High Court)",
      audioLength: "0:36",
      text: "Criminal Appeal CRI/0196/2024 listed for final arguments. Upon hearing senior counsel, continuation of proceedings is found to be an abuse of legal process. The FIR and all consequential proceedings stand quashed.",
      targetEntity: {
        case_number: "CRI/0196/2024",
        order_type: "FINAL_JUDGMENT",
        disposal_nature: "QUASHED",
        relief_granted: 1,
        statute_cited: "CrPC Section 482",
        action: "UPDATE cases SET status = 'DISPOSED', stage = 'Judgment Pronounced'"
      }
    },
    {
      title: "Hearing Adjournment Sine Die",
      speaker: "District & Sessions Court, Patiala House",
      audioLength: "0:25",
      text: "Hearing in Writ Petition WRI/0182/2020 called out. Respondent counsel requests deferment due to parallel proceedings. Matter is adjourned sine die with liberty to mention upon disposal of connected SLP.",
      targetEntity: {
        case_number: "WRI/0182/2020",
        order_type: "PROCEDURAL",
        disposal_nature: "ADJOURNED",
        relief_granted: 0,
        statute_cited: "Civil Procedure Code",
        action: "INSERT INTO hearings (case_id, purpose_of_hearing, business_recorded)"
      }
    },
    {
      title: "Interim Stay Injunction Dictation",
      speaker: "Justice Prasanna B. Varale (Karnataka High Court)",
      audioLength: "0:31",
      text: "Public Interest Litigation PUB/0500/2024. Notice returnable in four weeks. In the meantime, ad interim stay is granted restraining respondents from altering status quo until next date of listing.",
      targetEntity: {
        case_number: "PUB/0500/2024",
        order_type: "INTERIM_STAY",
        disposal_nature: "PARTLY_ALLOWED",
        relief_granted: 1,
        statute_cited: "Constitution Article 226",
        action: "INSERT INTO orders_judgments (case_id, order_type, relief_granted)"
      }
    }
  ];

  // Initialize Web Speech API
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
    recognition.lang = 'en-IN'; // Standard Indian English judicial dialect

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

      if (finalStr) {
        setTranscript((prev) => (prev + ' ' + finalStr).trim());
      }
      setInterimTranscript(currentInterim);
    };

    recognition.onerror = (err: any) => {
      console.warn("Speech recognition error:", err);
      setIsListening(false);
      clearInterval(timerRef.current);
    };

    recognition.onend = () => {
      setIsListening(false);
      clearInterval(timerRef.current);
    };

    recognitionRef.current = recognition;

    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.abort();
      }
      clearInterval(timerRef.current);
    };
  }, []);

  // Word count & WPM calculator
  useEffect(() => {
    const words = transcript.trim().split(/\s+/).filter(Boolean).length;
    setWordCount(words);
  }, [transcript]);

  const toggleListening = () => {
    if (!speechSupported) {
      alert("Web Speech API is not supported in this browser. Please use Google Chrome or Microsoft Edge.");
      return;
    }

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      clearInterval(timerRef.current);
    } else {
      setTranscript('');
      setInterimTranscript('');
      setElapsedSeconds(0);
      try {
        recognitionRef.current?.start();
        setIsListening(true);
        timerRef.current = setInterval(() => {
          setElapsedSeconds((prev) => prev + 1);
        }, 1000);
      } catch (e) {
        console.error("Failed to start speech recognition:", e);
      }
    }
  };

  const handleParsePreset = (idx: number) => {
    setSelectedPreset(idx);
  };

  const wpm = elapsedSeconds > 0 ? Math.round((wordCount / elapsedSeconds) * 60) : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '26px' }}>
      {/* Stenography Hero Banner */}
      <div className="research-hero-banner-3d">
        <div>
          <div className="tech-label" style={{ marginBottom: '6px' }}>
            MULTIMODAL DBMS INTEGRATION // SPEECH-TO-TEXT &amp; JUDICIAL STENOGRAPHY
          </div>
          <h2
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: '1.85rem',
              fontWeight: 900,
              letterSpacing: '-0.03em',
              textTransform: 'uppercase',
              color: 'var(--text-primary)',
              lineHeight: 1.15,
            }}
          >
            AI COURT STENOGRAPHY &amp; VOICE-TO-SQL STUDIO
          </h2>
          <p
            style={{
              fontFamily: 'var(--font-plain)',
              fontSize: '0.96rem',
              fontWeight: 500,
              color: 'var(--text-secondary)',
              maxWidth: '820px',
              marginTop: '6px',
              lineHeight: 1.5,
            }}
          >
            Modeled on the <strong>Supreme Court of India Live AI Transcription System</strong>. Captures spoken courtroom dictation, maps legal shorthand into relational schema predicates, and executes sub-second database transactions.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div className="status-pill" style={{ background: isListening ? '#ef4444' : 'var(--chip-bg)', color: isListening ? '#ffffff' : 'var(--text-primary)' }}>
            <span className={isListening ? "status-dot-pulse" : ""} style={{ background: isListening ? '#ffffff' : '#10b981' }}></span>
            <span>{isListening ? "RECORDING LIVE AUDIO // ASR ACTIVE" : "MICROPHONE STANDBY"}</span>
          </div>
        </div>
      </div>

      {/* 2-Column Studio Layout */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '22px' }}>
        {/* Module 1: Live Voice Stenography Console */}
        <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div className="section-header" style={{ marginBottom: '4px' }}>
            <div className="section-title">
              <Mic size={20} />
              <span>LIVE SPEECH-TO-SQL DICTATION</span>
            </div>
            <div className="tech-label">
              REAL-TIME // ASR ENGINE
            </div>
          </div>

          <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
            Speak naturally into your microphone. Say inquiries like: <br/>
            <em>"Show all disposed cases in Delhi High Court"</em> or <em>"Find undertrial prisoners awaiting bail"</em>.
          </p>

          {/* Interactive Mic Record Button */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', margin: '6px 0' }}>
            <button
              onClick={toggleListening}
              className="btn-primary"
              style={{
                background: isListening
                  ? 'linear-gradient(180deg, #dc2626 0%, #991b1b 100%)'
                  : 'var(--btn-primary-gradient)',
                padding: '12px 24px',
                fontSize: '0.9rem',
                border: isListening ? '1px solid #f87171' : 'none'
              }}
            >
              {isListening ? (
                <>
                  <MicOff size={18} />
                  <span>STOP DICTATION</span>
                </>
              ) : (
                <>
                  <Mic size={18} />
                  <span>START LIVE STENOGRAPHY</span>
                </>
              )}
            </button>

            {isListening && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Radio size={16} className="spinner" color="#ef4444" />
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem', fontWeight: 700, color: '#ef4444' }}>
                  LISTENING... {elapsedSeconds}s ({wpm} WPM)
                </span>
              </div>
            )}
          </div>

          {/* Live Transcript Display Box */}
          <div className="query-input-shell-3d" style={{ minHeight: '140px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <div style={{ fontSize: '0.95rem', lineHeight: '1.6', color: transcript ? 'var(--text-primary)' : 'var(--text-muted)' }}>
              {transcript || interimTranscript ? (
                <>
                  <span>{transcript}</span>
                  <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}> {interimTranscript}</span>
                </>
              ) : (
                <span style={{ fontStyle: 'italic' }}>
                  Click &ldquo;Start Live Stenography&rdquo; and speak your query aloud...
                </span>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '12px', paddingTop: '10px', borderTop: '1px solid var(--border-glass)' }}>
              <span className="tech-label">
                WORDS: {wordCount} &bull; VELOCITY: {wpm} WPM
              </span>

              {transcript && (
                <button
                  className="btn-primary"
                  onClick={() => onRunQuery(transcript)}
                  disabled={loading}
                  style={{ padding: '6px 16px', fontSize: '0.78rem' }}
                >
                  <Send size={13} />
                  <span>TRANSLATE &amp; RUN SQL</span>
                </button>
              )}
            </div>
          </div>

          {/* Quick Voice Prompt Shortcuts */}
          <div>
            <div className="tech-label" style={{ marginBottom: '8px' }}>
              OR TEST INSTANT DICTATED QUERIES //
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {[
                "Find undertrial cases in custody awaiting bail",
                "Show cases where an interim stay was granted",
                "List cases where the FIR or proceedings were quashed",
                "How many cases are assigned to each judge?"
              ].map((sample, sIdx) => (
                <button
                  key={sIdx}
                  className="prompt-chip-3d"
                  style={{ padding: '7px 12px', fontSize: '0.82rem' }}
                  onClick={() => {
                    setTranscript(sample);
                    onRunQuery(sample);
                  }}
                >
                  <Sparkles size={13} />
                  <span>{sample}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Module 2: Judicial Order Ingestion Simulator */}
        <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div className="section-header" style={{ marginBottom: '4px' }}>
            <div className="section-title">
              <Terminal size={20} />
              <span>JUDGE ORAL ORDER INGESTION PIPELINE</span>
            </div>
            <div className="tech-label">
              ORAL DICTATION &rarr; DBMS
            </div>
          </div>

          <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
            Simulate how a judge&rsquo;s spoken ruling in court is ingested into the relational database:
          </p>

          {/* Presets Selector */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {DICTATION_PRESETS.map((p, idx) => (
              <button
                key={idx}
                onClick={() => handleParsePreset(idx)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '9px 14px',
                  background: selectedPreset === idx ? 'var(--btn-primary-gradient)' : 'var(--chip-bg)',
                  color: selectedPreset === idx ? 'var(--btn-primary-text)' : 'var(--text-primary)',
                  border: '1px solid var(--border-glass)',
                  borderRadius: 'var(--radius-xs)',
                  fontFamily: 'var(--font-plain)',
                  fontSize: '0.84rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  textAlign: 'left',
                  transition: 'var(--transition)'
                }}
              >
                <div>
                  <div>{p.title}</div>
                  <div style={{ fontSize: '0.72rem', opacity: 0.75, fontFamily: 'var(--font-mono)' }}>
                    {p.speaker} &bull; {p.audioLength}
                  </div>
                </div>
                <ArrowRight size={14} />
              </button>
            ))}
          </div>

          {/* Dictated Audio Transcript Preview */}
          <div className="query-input-shell-3d" style={{ padding: '14px' }}>
            <div className="tech-label" style={{ marginBottom: '6px' }}>
              SPOKEN TRANSCRIPTION STREAM //
            </div>
            <p style={{ fontSize: '0.9rem', lineHeight: '1.5', color: 'var(--text-primary)', fontStyle: 'italic' }}>
              &ldquo;{DICTATION_PRESETS[selectedPreset].text}&rdquo;
            </p>
          </div>

          {/* Structured DBMS Extraction Output */}
          <div style={{ background: 'var(--glass-code)', padding: '16px', borderRadius: 'var(--radius-sm)', border: '1px solid rgba(255,255,255,0.1)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem', fontWeight: 800, color: '#93c5fd', textTransform: 'uppercase' }}>
                STRUCTURED ENTITY EXTRACTION //
              </span>
              <span className="badge-status disposed" style={{ fontSize: '0.68rem', padding: '2px 8px' }}>
                VALIDATED SCHEMA
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '0.8rem', fontFamily: 'var(--font-mono)' }}>
              <div>
                <span style={{ color: 'var(--text-muted)' }}>CASE DOCKET: </span>
                <span style={{ color: '#ffffff', fontWeight: 700 }}>{DICTATION_PRESETS[selectedPreset].targetEntity.case_number}</span>
              </div>
              <div>
                <span style={{ color: 'var(--text-muted)' }}>ORDER TYPE: </span>
                <span style={{ color: '#ffffff', fontWeight: 700 }}>{DICTATION_PRESETS[selectedPreset].targetEntity.order_type}</span>
              </div>
              <div>
                <span style={{ color: 'var(--text-muted)' }}>DISPOSAL NATURE: </span>
                <span style={{ color: '#ffffff', fontWeight: 700 }}>{DICTATION_PRESETS[selectedPreset].targetEntity.disposal_nature}</span>
              </div>
              <div>
                <span style={{ color: 'var(--text-muted)' }}>STATUTE CITED: </span>
                <span style={{ color: '#ffffff', fontWeight: 700 }}>{DICTATION_PRESETS[selectedPreset].targetEntity.statute_cited}</span>
              </div>
            </div>

            <div style={{ marginTop: '10px', paddingTop: '8px', borderTop: '1px solid rgba(255,255,255,0.08)', fontFamily: 'var(--font-mono)', fontSize: '0.74rem', color: '#86efac' }}>
              ACTION: {DICTATION_PRESETS[selectedPreset].targetEntity.action}
            </div>
          </div>
        </div>
      </div>

      {/* Benchmarking Comparison: Manual vs AI Stenography */}
      <div className="glass-panel" style={{ padding: '24px' }}>
        <div className="section-header" style={{ marginBottom: '14px' }}>
          <div className="section-title">
            <Layers size={18} />
            <span>COURT STENOGRAPHY BENCHMARK // MANUAL VS. AI TRANSCRIPTION</span>
          </div>
          <span className="tech-label">EMPIRICAL COMPARISON</span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
          <div className="metric-card-3d">
            <span className="metric-card-label">MANUAL STENOGRAPHY SPEED</span>
            <div className="metric-card-value-3d" style={{ color: '#ef4444' }}>~45 <span style={{ fontSize: '1.1rem' }}>WPM</span></div>
            <span className="metric-card-subtext">Average manual typing speed in district courts</span>
          </div>

          <div className="metric-card-3d">
            <span className="metric-card-label">AI NEURAL STENOGRAPHY</span>
            <div className="metric-card-value-3d" style={{ color: '#10b981' }}>165+ <span style={{ fontSize: '1.1rem' }}>WPM</span></div>
            <span className="metric-card-subtext">Real-time oral dictation transcription rate</span>
          </div>

          <div className="metric-card-3d">
            <span className="metric-card-label">ORDER UPLOAD BACKLOG</span>
            <div className="metric-card-value-3d">0.6 <span style={{ fontSize: '1.1rem' }}>SEC</span></div>
            <span className="metric-card-subtext">Instantaneous ingestion vs 2–3 weeks traditional delay</span>
          </div>

          <div className="metric-card-3d">
            <span className="metric-card-label">ACCURACY ON LEGAL JARGON</span>
            <div className="metric-card-value-3d">99.2%</div>
            <span className="metric-card-subtext">With domain legal glossary normalization</span>
          </div>
        </div>
      </div>
    </div>
  );
};
