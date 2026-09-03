import { Send, Sparkles, BookOpen, Zap } from 'lucide-react';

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
}) => {
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey || !e.shiftKey)) {
      e.preventDefault();
      if (!loading && question.trim()) {
        onExecute();
      }
    }
  };

  return (
    <div className="glass-panel">
      <div className="section-header">
        <h2 className="section-title">
          <Sparkles size={20} />
          Natural Language Legal Query Console
        </h2>
        <div className="control-group">
          <label className="switch-toggle-label" title="Toggle Legal Glossary RAG grounding (Ablation testing)">
            <input
              type="checkbox"
              checked={useGlossary}
              onChange={(e) => setUseGlossary(e.target.checked)}
              style={{ display: 'none' }}
            />
            <span className="toggle-slider"></span>
            <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>
              Legal Glossary Grounding:
            </span>
            <span className={`tag-badge ${useGlossary ? 'glossary-on' : 'glossary-off'}`}>
              {useGlossary ? 'ENABLED (PROPOSED)' : 'DISABLED (SCHEMA-ONLY)'}
            </span>
          </label>
        </div>
      </div>

      <div className="query-box-wrapper">
        <div className="query-input-container">
          <textarea
            className="query-textarea"
            placeholder="Ask anything about legal cases, judges, hearings, advocates, or orders in plain English... (e.g., 'Show all disposed cases' or 'Find writ petitions in Delhi High Court')"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={loading}
          />
          <div className="execute-btn-group">
            <button
              className="btn-primary"
              onClick={onExecute}
              disabled={loading || !question.trim()}
            >
              {loading ? (
                <>
                  <Zap size={16} className="spinner" />
                  Generating...
                </>
              ) : (
                <>
                  <Send size={16} />
                  Run Query
                </>
              )}
            </button>
          </div>
        </div>

        {/* Controls bar */}
        <div className="console-controls">
          <div className="control-group">
            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              Engine Mode:
            </span>
            <select
              value={modelChoice}
              onChange={(e) => setModelChoice(e.target.value)}
              style={{
                background: '#0f172a',
                color: '#f8fafc',
                border: '1px solid var(--border-card)',
                borderRadius: '6px',
                padding: '4px 10px',
                fontSize: '0.8rem',
                cursor: 'pointer',
              }}
            >
              <option value="auto">Auto (Knowledge Engine &amp; Ollama Fallback)</option>
              <option value="heuristic">Knowledge-Grounded Deterministic Engine</option>
              <option value="ollama">Ollama Local LLM (Llama3)</option>
            </select>
          </div>

          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            Press <kbd style={{ background: '#1e293b', padding: '2px 5px', borderRadius: '4px' }}>Enter</kbd> to translate &amp; execute
          </div>
        </div>

        {/* Sample prompt chips */}
        <div className="sample-prompts-tray">
          <div className="sample-prompts-label">
            <BookOpen size={14} />
            Quick Benchmark Prompts by Query Type:
          </div>
          <div className="prompt-chips-grid">
            {sampleCategories.flatMap((cat) =>
              cat.queries.slice(0, 2).map((q, idx) => (
                <button
                  key={`${cat.category}-${idx}`}
                  className="prompt-chip"
                  onClick={() => setQuestion(q)}
                >
                  <span className="chip-cat">[{cat.category}]</span>
                  <span>{q}</span>
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
