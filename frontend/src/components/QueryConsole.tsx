import React, { useState, useRef } from 'react';
import { Send, BookOpen, Zap, History, Terminal, Mic, MicOff } from 'lucide-react';

interface QueryConsoleProps {
  question: string;
  setQuestion: (q: string) => void;
  onExecute: () => void;
  loading: boolean;
  useGlossary: boolean;
  setUseGlossary: (val: boolean) => void;
  modelChoice: string;
  setModelChoice: (val: string) => void;
  sampleCategories: { category: string; queries: string[] }[];
  queryHistory?: string[];
}

export const QueryConsole: React.FC<QueryConsoleProps> = ({
  question,
  setQuestion,
  onExecute,
  loading,
  useGlossary,
  setUseGlossary,
  modelChoice,
  setModelChoice,
  sampleCategories,
  queryHistory = [],
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<any>(null);

  const toggleVoice = () => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert('Speech Recognition is not supported in this browser. Please use Google Chrome or Microsoft Edge.');
      return;
    }

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = 'en-IN';
      recognition.continuous = false;
      recognition.interimResults = true;

      recognition.onstart = () => {
        setIsListening(true);
      };

      recognition.onresult = (event: any) => {
        let finalTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript;
          }
        }
        if (finalTranscript) {
          setQuestion(finalTranscript.trim());
        }
      };

      recognition.onerror = () => {
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (e) {
      console.error('Speech recognition error:', e);
      setIsListening(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey || !e.shiftKey)) {
      e.preventDefault();
      if (!loading && question.trim()) {
        onExecute();
      }
    }
  };

  const categoriesList = ['All', ...sampleCategories.map((c) => c.category)];

  const displayedQueries =
    selectedCategory === 'All'
      ? sampleCategories.flatMap((c) => c.queries.slice(0, 2).map((q) => ({ cat: c.category, query: q })))
      : (sampleCategories.find((c) => c.category === selectedCategory)?.queries || []).map((q) => ({
          cat: selectedCategory,
          query: q,
        }));

  return (
    <div className="glass-panel">
      {/* Console Section Header */}
      <div className="section-header">
        <div className="section-title">
          <Terminal size={22} strokeWidth={2.4} />
          <div>
            <div>NATURAL LANGUAGE QUERY INTERFACE</div>
            <div className="tech-label" style={{ marginTop: '2px' }}>
              INPUT SPEC // PLAIN ENGLISH &bull; RETRIEVAL // SCHEMA + GLOSSARY RAG
            </div>
          </div>
        </div>

        {/* 3D Tactile Toggle Switch */}
        <div className="toggle-wrapper" title="Compare Proposed Legal Glossary RAG vs Baseline Schema-Only">
          <label className="switch-label">
            <input
              type="checkbox"
              checked={useGlossary}
              onChange={(e) => setUseGlossary(e.target.checked)}
              style={{ display: 'none' }}
            />
            <div className={`switch-track-3d ${useGlossary ? 'active' : ''}`}>
              <div className="switch-thumb-3d"></div>
            </div>
            <span style={{ fontFamily: 'var(--font-tech)', fontSize: '0.84rem', fontWeight: 800, textTransform: 'uppercase' }}>
              GLOSSARY GROUNDING:
            </span>
            <span className={`tag-badge ${useGlossary ? 'glossary-on' : 'glossary-off'}`}>
              {useGlossary ? 'ACTIVE // PROPOSED RAG' : 'DISABLED // SCHEMA ONLY'}
            </span>
          </label>
        </div>
      </div>

      <div className="query-box-container">
        {/* 3D Query Input Shell */}
        <div className="query-input-shell-3d">
          <textarea
            className="query-textarea"
            placeholder="Query cases, presiding judges, bail orders, or hearing dates in natural language... e.g. 'Show all disposed cases' or 'Find writ petitions in Delhi High Court'"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={loading}
            rows={3}
          />

          <div className="query-input-footer">
            <div className="query-hints-left">
              <div className="engine-select-box">
                <span>ENGINE:</span>
                <select
                  className="glass-select-3d"
                  value={modelChoice}
                  onChange={(e) => setModelChoice(e.target.value)}
                >
                  <option value="auto">AUTO // KNOWLEDGE ENGINE + LOCAL LLM</option>
                  <option value="heuristic">DETERMINISTIC // KNOWLEDGE-GROUNDED RULE ENGINE</option>
                  <option value="ollama">LOCAL LLM // OLLAMA (LLAMA-3)</option>
                </select>
              </div>

              <div className="kbd-shortcut">
                EXECUTE // <kbd>CTRL</kbd> + <kbd>ENTER</kbd>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <button
                type="button"
                className={`btn-secondary ${isListening ? 'listening-pulse' : ''}`}
                onClick={toggleVoice}
                title={isListening ? 'Listening... click to stop' : 'Dictate query using voice'}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  background: isListening ? 'rgba(239, 68, 68, 0.2)' : undefined,
                  borderColor: isListening ? 'var(--porsche-red)' : undefined,
                  color: isListening ? 'var(--porsche-red)' : undefined,
                }}
              >
                {isListening ? <MicOff size={15} /> : <Mic size={15} />}
                <span>{isListening ? 'LISTENING...' : 'VOICE'}</span>
              </button>

              <button
                className="btn-primary"
                onClick={onExecute}
                disabled={loading || !question.trim()}
              >
                {loading ? (
                  <>
                    <Zap size={15} className="spinner" />
                    <span>SYNTHESIZING...</span>
                  </>
                ) : (
                  <>
                    <Send size={15} />
                    <span>EXECUTE QUERY</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Query History Recall */}
        {queryHistory.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '4px', fontFamily: 'var(--font-mono)', fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 800, textTransform: 'uppercase' }}>
              <History size={13} />
              RECENT //
            </span>
            {queryHistory.map((h, i) => (
              <button
                key={i}
                className="btn-secondary"
                style={{ padding: '3px 10px', fontSize: '0.75rem', borderRadius: 'var(--radius-xs)' }}
                onClick={() => setQuestion(h)}
              >
                {h.length > 40 ? `${h.substring(0, 40)}...` : h}
              </button>
            ))}
          </div>
        )}

        {/* 3D Prompt Chips */}
        <div className="sample-prompts-tray">
          <div className="prompt-tray-header">
            <div className="prompt-tray-title">
              <BookOpen size={16} />
              <span>BENCHMARK TEMPLATES</span>
              <span className="tech-label" style={{ marginLeft: '8px' }}>
                // CLICK TO LOAD
              </span>
            </div>

            {/* Category Filter Pills */}
            <div style={{ display: 'flex', gap: '4px', background: 'var(--bg-canvas-subtle)', padding: '3px', borderRadius: 'var(--radius-xs)', border: '1px solid var(--border-glass)' }}>
              {categoriesList.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  style={{
                    background: selectedCategory === cat ? 'var(--btn-primary-gradient)' : 'transparent',
                    color: selectedCategory === cat ? 'var(--btn-primary-text)' : 'var(--text-secondary)',
                    border: 'none',
                    padding: '4px 10px',
                    borderRadius: 'var(--radius-xs)',
                    fontFamily: 'var(--font-tech)',
                    fontSize: '0.75rem',
                    fontWeight: 800,
                    textTransform: 'uppercase',
                    cursor: 'pointer',
                    boxShadow: selectedCategory === cat ? '0 1px 3px rgba(0,0,0,0.2)' : 'none',
                    transition: 'var(--transition)',
                  }}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="prompt-chips-grid">
            {displayedQueries.map((item, idx) => (
              <button
                key={idx}
                className="prompt-chip-3d"
                onClick={() => setQuestion(item.query)}
              >
                <span className="chip-cat">{item.cat}</span>
                <span>{item.query}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
