import React, { useState, useRef, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  Play,
  Mic,
  MicOff,
  Clock,
  ArrowRight,
  Zap,
  Info,
  SlidersHorizontal,
} from 'lucide-react';
import { Button, Card, Chip, Select, Switch, Tooltip } from './ui';
import { useToast } from './ui';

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

function getCategoryStyle(category: string): { bg: string; color: string } {
  const c = category.toLowerCase();
  if (c.includes('filter')) return { bg: 'var(--cat-filters-bg)', color: 'var(--cat-filters-text)' };
  if (c.includes('date')) return { bg: 'var(--cat-dates-bg)', color: 'var(--cat-dates-text)' };
  if (c.includes('join')) return { bg: 'var(--cat-joins-bg)', color: 'var(--cat-joins-text)' };
  if (c.includes('agg')) return { bg: 'var(--cat-agg-bg)', color: 'var(--cat-agg-text)' };
  return { bg: 'var(--cat-hr-bg)', color: 'var(--cat-hr-text)' };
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
  const { showToast } = useToast();
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [isListening, setIsListening] = useState(false);
  const [hoveredTemplate, setHoveredTemplate] = useState<number | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const recognitionRef = useRef<any>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-grow textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(Math.max(el.scrollHeight, 88), 220)}px`;
  }, [question]);

  const toggleVoice = () => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      showToast('Speech recognition requires Chrome or Edge', 'error');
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

      recognition.onstart = () => setIsListening(true);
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
      recognition.onerror = () => setIsListening(false);
      recognition.onend = () => setIsListening(false);

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsListening(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
      {/* Hero Input Card */}
      <Card>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
            <label htmlFor="nl-query-input" style={{ fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--text)' }}>
              Natural language inquiry
            </label>
            <span className="mono" style={{ fontSize: 'var(--text-xs)', color: 'var(--text-subtle)' }}>
              {question.length} chars
            </span>
          </div>

          <textarea
            id="nl-query-input"
            ref={textareaRef}
            className="query-textarea"
            placeholder="Ask anything about court cases, e.g. 'Show all disposed cases filed in 2023'"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={loading}
            rows={3}
          />

          {/* Toolbar */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              flexWrap: 'wrap',
              paddingTop: '4px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setShowAdvanced((v) => !v)}
                aria-expanded={showAdvanced}
              >
                <SlidersHorizontal size={15} strokeWidth={1.75} />
                <span>{showAdvanced ? 'Hide options' : 'Engine & RAG options'}</span>
              </Button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <Button
                type="button"
                variant={isListening ? 'danger' : 'secondary'}
                onClick={toggleVoice}
                aria-label={isListening ? 'Stop voice dictation' : 'Start voice dictation'}
              >
                {isListening ? <MicOff size={17} strokeWidth={1.75} /> : <Mic size={17} strokeWidth={1.75} />}
                <span>{isListening ? 'Listening...' : 'Voice'}</span>
              </Button>

              <Button
                type="button"
                variant="primary"
                onClick={onExecute}
                disabled={loading || !question.trim()}
              >
                {loading ? (
                  <>
                    <Zap size={17} strokeWidth={1.75} className="spin" />
                    <span>Searching...</span>
                  </>
                ) : (
                  <>
                    <Play size={16} strokeWidth={1.75} />
                    <span>Search cases</span>
                    <span
                      className="kbd-hint"
                      style={{
                        background: 'rgba(255,255,255,0.18)',
                        borderColor: 'rgba(255,255,255,0.25)',
                        color: 'inherit',
                        marginLeft: '2px',
                      }}
                    >
                      Ctrl + Enter
                    </span>
                  </>
                )}
              </Button>
            </div>
          </div>

          {/* Collapsible Engine & RAG Options */}
          {showAdvanced && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '14px',
                flexWrap: 'wrap',
                padding: '12px 14px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--surface-2)',
                border: '1px solid var(--border)',
              }}
            >
              <Select
                value={modelChoice}
                onChange={(e) => setModelChoice(e.target.value)}
                aria-label="SQL generation engine"
              >
                <option value="auto">Auto (RAG + LLM / Heuristic)</option>
                <option value="heuristic">Deterministic Knowledge Engine</option>
                <option value="ollama">Local LLM (Ollama)</option>
              </Select>

              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <Switch
                  id="glossary-rag-switch"
                  checked={useGlossary}
                  onChange={setUseGlossary}
                  label="Glossary grounding"
                />
                <Tooltip content="Retrieval-Augmented Generation (RAG): injects legal domain definitions (e.g. 'disposed', 'undertrial', 'quashed') into SQL synthesis.">
                  <span style={{ color: 'var(--text-subtle)', display: 'inline-flex', cursor: 'help' }} tabIndex={0}>
                    <Info size={15} strokeWidth={1.75} />
                  </span>
                </Tooltip>
              </div>
            </div>
          )}

          {/* Recent Queries */}
          {queryHistory.length > 0 && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                flexWrap: 'wrap',
                paddingTop: '10px',
                borderTop: '1px solid var(--border)',
              }}
            >
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  fontSize: 'var(--text-xs)',
                  color: 'var(--text-subtle)',
                  fontWeight: 500,
                }}
              >
                <Clock size={13} strokeWidth={1.75} />
                Recent:
              </span>
              {queryHistory.map((h, i) => (
                <Chip key={i} clickable onClick={() => setQuestion(h)}>
                  {h.length > 44 ? `${h.slice(0, 44)}...` : h}
                </Chip>
              ))}
            </div>
          )}
        </div>
      </Card>

      {/* Benchmark Templates Section */}
      {sampleCategories.length > 0 && (
        <section className="section-block">
          <div className="section-heading-row">
            <div>
              <h2 className="section-heading" style={{ fontSize: 'var(--text-md)' }}>
                Benchmark templates
              </h2>
              <p className="section-caption">Click any template to load it into the query editor</p>
            </div>

            {/* Category Pill Tabs */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }} role="tablist" aria-label="Template categories">
              {categoriesList.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedCategory(cat)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: 'var(--radius-full)',
                      border: '1px solid',
                      borderColor: active ? 'var(--primary)' : 'var(--border)',
                      background: active ? 'var(--primary-soft)' : 'var(--surface)',
                      color: active ? 'var(--primary)' : 'var(--text-muted)',
                      fontSize: 'var(--text-xs)',
                      fontWeight: active ? 600 : 500,
                      cursor: 'pointer',
                      transition: 'all 150ms ease-out',
                    }}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Responsive Cards Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
              gap: '12px',
            }}
          >
            {displayedQueries.map((item, idx) => {
              const catColors = getCategoryStyle(item.cat);
              const isHover = hoveredTemplate === idx;
              return (
                <motion.button
                  key={`${item.cat}-${idx}`}
                  type="button"
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.99 }}
                  onMouseEnter={() => setHoveredTemplate(idx)}
                  onMouseLeave={() => setHoveredTemplate(null)}
                  onClick={() => setQuestion(item.query)}
                  style={{
                    textAlign: 'left',
                    background: 'var(--surface)',
                    border: '1px solid',
                    borderColor: isHover ? 'var(--primary-border)' : 'var(--border)',
                    borderRadius: 'var(--radius-md)',
                    padding: '14px 16px',
                    boxShadow: isHover ? 'var(--shadow-md)' : 'var(--shadow-xs)',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '10px',
                    transition: 'border-color 150ms ease-out, box-shadow 150ms ease-out',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                    <span
                      style={{
                        background: catColors.bg,
                        color: catColors.color,
                        fontSize: '11px',
                        fontWeight: 600,
                        letterSpacing: '0.04em',
                        textTransform: 'uppercase',
                        padding: '2px 8px',
                        borderRadius: 'var(--radius-full)',
                      }}
                    >
                      {item.cat}
                    </span>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontSize: '12px',
                        fontWeight: 500,
                        color: 'var(--primary)',
                        opacity: isHover ? 1 : 0,
                        transition: 'opacity 150ms ease-out',
                      }}
                    >
                      Use this <ArrowRight size={13} />
                    </span>
                  </div>
                  <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text)', fontWeight: 500, lineHeight: 1.45 }}>
                    {item.query}
                  </div>
                </motion.button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
