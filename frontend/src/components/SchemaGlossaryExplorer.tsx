import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  BookOpen,
  Database,
  Search,
  Copy,
  Check,
  KeyRound,
  Link2,
  ChevronDown,
  Table2,
} from 'lucide-react';
import { Badge, Button, Card, Chip, Tabs, Tooltip, useToast } from './ui';

interface SchemaInfo {
  tables: {
    [tableName: string]: {
      description: string;
      columns: { [colName: string]: string };
      relations: string[];
      record_count: number;
    };
  };
}

interface GlossaryTerm {
  term: string;
  synonyms: string[];
  legal_definition: string;
  sql_mapping: {
    table?: string;
    column?: string;
    operator?: string;
    value?: string;
    sql_snippet?: string;
  };
}

interface SchemaGlossaryExplorerProps {
  schema: SchemaInfo | null;
  glossary: GlossaryTerm[];
}

function highlightMatch(text: string, query: string): React.ReactNode {
  if (!query.trim()) return text;
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  return parts.map((part, i) =>
    part.toLowerCase() === query.toLowerCase() ? (
      <mark
        key={i}
        style={{
          background: 'var(--primary-soft)',
          color: 'var(--primary)',
          padding: '0 2px',
          borderRadius: 3,
          fontWeight: 600,
        }}
      >
        {part}
      </mark>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    )
  );
}

function inferTypeColor(desc: string): { label: string; tone: 'primary' | 'info' | 'warning' | 'neutral' } {
  const d = desc.toLowerCase();
  if (d.includes('integer') || d.includes('int') || d.includes('number')) return { label: 'INT', tone: 'warning' };
  if (d.includes('date') || d.includes('time')) return { label: 'DATE', tone: 'info' };
  if (d.includes('bool') || d.includes('1') || d.includes('flag')) return { label: 'BOOL', tone: 'primary' };
  return { label: 'TEXT', tone: 'neutral' };
}

export const SchemaGlossaryExplorer: React.FC<SchemaGlossaryExplorerProps> = ({
  schema,
  glossary,
}) => {
  const { showToast } = useToast();
  const [subTab, setSubTab] = useState<'glossary' | 'schema'>('glossary');
  const [glossarySearch, setGlossarySearch] = useState('');
  const [letterFilter, setLetterFilter] = useState<string>('All');
  const [copiedTerm, setCopiedTerm] = useState<string | null>(null);
  const [expandedTables, setExpandedTables] = useState<Set<string>>(new Set(['cases']));
  const searchRef = useRef<HTMLInputElement>(null);

  // "/" keyboard shortcut to focus search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const letters = useMemo(() => {
    const set = new Set<string>();
    glossary.forEach((g) => {
      const ch = g.term.charAt(0).toUpperCase();
      if (/[A-Z]/.test(ch)) set.add(ch);
    });
    return ['All', ...Array.from(set).sort()];
  }, [glossary]);

  const filteredGlossary = useMemo(() => {
    return glossary.filter((item) => {
      const matchesLetter =
        letterFilter === 'All' || item.term.charAt(0).toUpperCase() === letterFilter;
      const q = glossarySearch.toLowerCase();
      const matchesSearch =
        !q ||
        item.term.toLowerCase().includes(q) ||
        item.legal_definition.toLowerCase().includes(q) ||
        item.synonyms.some((s) => s.toLowerCase().includes(q));
      return matchesLetter && matchesSearch;
    });
  }, [glossary, glossarySearch, letterFilter]);

  const copySnippet = (term: string, snippet: string) => {
    navigator.clipboard.writeText(snippet);
    setCopiedTerm(term);
    showToast(`Copied SQL predicate for "${term}"`, 'success');
    setTimeout(() => setCopiedTerm(null), 1800);
  };

  const toggleTable = (name: string) => {
    setExpandedTables((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Top Controls */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '14px', flexWrap: 'wrap' }}>
        <Tabs
          value={subTab}
          onChange={setSubTab}
          options={[
            {
              value: 'glossary',
              label: (
                <>
                  <BookOpen size={15} />
                  <span>Legal glossary ({glossary.length})</span>
                </>
              ),
            },
            {
              value: 'schema',
              label: (
                <>
                  <Database size={15} />
                  <span>Database schema ({schema ? Object.keys(schema.tables).length : 7})</span>
                </>
              ),
            },
          ]}
        />

        {subTab === 'glossary' && (
          <div className="ui-input-wrap" style={{ width: '320px', maxWidth: '100%' }}>
            <Search size={15} strokeWidth={1.75} className="ui-input-icon" />
            <input
              ref={searchRef}
              type="text"
              className="ui-input has-icon"
              placeholder="Search legal terms & synonyms..."
              value={glossarySearch}
              onChange={(e) => setGlossarySearch(e.target.value)}
              aria-label="Search legal glossary"
              style={{ paddingRight: '36px' }}
            />
            <span
              className="kbd-hint"
              style={{ position: 'absolute', right: '10px', pointerEvents: 'none' }}
            >
              /
            </span>
          </div>
        )}
      </div>

      {/* Sub-tab 1: Legal Glossary */}
      {subTab === 'glossary' && (
        <>
          {/* Alphabetical Filter */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {letters.map((l) => {
              const active = letterFilter === l;
              return (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLetterFilter(l)}
                  style={{
                    minWidth: 32,
                    height: 30,
                    padding: '0 8px',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid',
                    borderColor: active ? 'var(--primary)' : 'var(--border)',
                    background: active ? 'var(--primary-soft)' : 'var(--surface)',
                    color: active ? 'var(--primary)' : 'var(--text-muted)',
                    fontSize: '12px',
                    fontWeight: active ? 600 : 500,
                    cursor: 'pointer',
                  }}
                >
                  {l}
                </button>
              );
            })}
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
              gap: '16px',
            }}
          >
            {filteredGlossary.map((item, idx) => {
              const snippet = item.sql_mapping.sql_snippet || '';
              const isCopied = copiedTerm === item.term;
              return (
                <motion.div
                  key={item.term + idx}
                  whileHover={{ y: -2 }}
                  transition={{ duration: 0.15 }}
                  className="ui-card interactive"
                  style={{
                    padding: '20px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px' }}>
                    <h3 style={{ fontSize: '18px', fontWeight: 600, color: 'var(--text)', textTransform: 'capitalize' }}>
                      {highlightMatch(item.term, glossarySearch)}
                    </h3>
                    <Badge tone="primary">Domain</Badge>
                  </div>

                  {item.synonyms.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      {item.synonyms.map((syn, sIdx) => (
                        <Chip key={sIdx}>{highlightMatch(syn, glossarySearch)}</Chip>
                      ))}
                    </div>
                  )}

                  <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', lineHeight: 1.6 }}>
                    {highlightMatch(item.legal_definition, glossarySearch)}
                  </p>

                  {snippet && (
                    <div
                      style={{
                        marginTop: 'auto',
                        paddingTop: '10px',
                        borderTop: '1px solid var(--border)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                      }}
                    >
                      <code
                        className="mono"
                        style={{
                          fontSize: '12px',
                          background: 'var(--surface-2)',
                          border: '1px solid var(--border)',
                          padding: '6px 10px',
                          borderRadius: '6px',
                          color: 'var(--text)',
                          flex: 1,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                        title={snippet}
                      >
                        {snippet}
                      </code>
                      <Tooltip content="Copy SQL predicate">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          iconOnly
                          onClick={() => copySnippet(item.term, snippet)}
                          aria-label={`Copy SQL snippet for ${item.term}`}
                        >
                          {isCopied ? <Check size={14} color="var(--success)" /> : <Copy size={14} />}
                        </Button>
                      </Tooltip>
                    </div>
                  )}
                </motion.div>
              );
            })}
          </div>
        </>
      )}

      {/* Sub-tab 2: Database Schema + ER Diagram */}
      {subTab === 'schema' && schema && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {/* Clean SVG Entity Relationship Diagram */}
          <Card>
            <div style={{ marginBottom: '12px' }}>
              <h2 className="section-heading" style={{ fontSize: 'var(--text-md)' }}>
                Entity-Relationship Overview
              </h2>
              <p className="section-caption">
                7 normalized relational tables linked via foreign key constraints around the central <span className="mono">cases</span> table
              </p>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <svg viewBox="0 0 860 250" width="100%" height="230" style={{ minWidth: 680 }}>
                {/* Connector lines to central cases node */}
                <g stroke="var(--border-strong)" strokeWidth="1.5" strokeDasharray="4 3">
                  <line x1="150" y1="55" x2="360" y2="115" />
                  <line x1="150" y1="190" x2="360" y2="135" />
                  <line x1="500" y1="115" x2="690" y2="45" />
                  <line x1="500" y1="125" x2="690" y2="105" />
                  <line x1="500" y1="135" x2="690" y2="165" />
                  <line x1="500" y1="145" x2="690" y2="220" />
                </g>

                {/* Left Nodes */}
                {[
                  { name: 'courts', rows: schema.tables.courts?.record_count ?? 10, x: 20, y: 28 },
                  { name: 'judges', rows: schema.tables.judges?.record_count ?? 24, x: 20, y: 162 },
                ].map((n) => (
                  <g key={n.name} transform={`translate(${n.x}, ${n.y})`} onClick={() => toggleTable(n.name)} style={{ cursor: 'pointer' }}>
                    <rect width="145" height="52" rx="10" fill="var(--surface-2)" stroke="var(--border-strong)" />
                    <text x="14" y="23" fill="var(--text)" fontFamily="var(--font-mono)" fontSize="13" fontWeight="600">{n.name}</text>
                    <text x="14" y="40" fill="var(--text-subtle)" fontFamily="var(--font-mono)" fontSize="11">{n.rows} rows</text>
                  </g>
                ))}

                {/* Center Hub: cases */}
                <g transform="translate(355, 92)" onClick={() => toggleTable('cases')} style={{ cursor: 'pointer' }}>
                  <rect width="150" height="66" rx="12" fill="var(--primary-soft)" stroke="var(--primary)" strokeWidth="1.5" />
                  <text x="16" y="28" fill="var(--primary)" fontFamily="var(--font-mono)" fontSize="14" fontWeight="700">cases</text>
                  <text x="16" y="48" fill="var(--text-muted)" fontFamily="var(--font-mono)" fontSize="11">
                    {schema.tables.cases?.record_count ?? 600} rows · hub
                  </text>
                </g>

                {/* Right Nodes */}
                {[
                  { name: 'parties', rows: schema.tables.parties?.record_count ?? 1200, x: 685, y: 18 },
                  { name: 'hearings', rows: schema.tables.hearings?.record_count ?? 1825, x: 685, y: 78 },
                  { name: 'orders_judgments', rows: schema.tables.orders_judgments?.record_count ?? 318, x: 685, y: 138 },
                  { name: 'acts_sections', rows: schema.tables.acts_sections?.record_count ?? 899, x: 685, y: 196 },
                ].map((n) => (
                  <g key={n.name} transform={`translate(${n.x}, ${n.y})`} onClick={() => toggleTable(n.name)} style={{ cursor: 'pointer' }}>
                    <rect width="155" height="46" rx="10" fill="var(--surface-2)" stroke="var(--border-strong)" />
                    <text x="12" y="20" fill="var(--text)" fontFamily="var(--font-mono)" fontSize="12.5" fontWeight="600">{n.name}</text>
                    <text x="12" y="36" fill="var(--text-subtle)" fontFamily="var(--font-mono)" fontSize="11">{n.rows} rows</text>
                  </g>
                ))}
              </svg>
            </div>
          </Card>

          {/* Expandable Table Cards */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {Object.entries(schema.tables).map(([tblName, info]) => {
              const isOpen = expandedTables.has(tblName);
              return (
                <div key={tblName} className="ui-card" style={{ padding: 0, overflow: 'hidden' }}>
                  <button
                    type="button"
                    onClick={() => toggleTable(tblName)}
                    aria-expanded={isOpen}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '16px 20px',
                      background: 'transparent',
                      border: 'none',
                      cursor: 'pointer',
                      textAlign: 'left',
                      gap: '12px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <Table2 size={18} strokeWidth={1.75} color="var(--primary)" />
                      <div>
                        <div className="mono" style={{ fontSize: 'var(--text-md)', fontWeight: 600, color: 'var(--text)' }}>
                          {tblName}
                        </div>
                        <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
                          {info.description}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
                      <Badge tone="neutral">
                        <span className="mono">{info.record_count}</span> rows
                      </Badge>
                      <motion.span
                        animate={{ rotate: isOpen ? 180 : 0 }}
                        transition={{ duration: 0.18 }}
                        style={{ display: 'inline-flex', color: 'var(--text-subtle)' }}
                      >
                        <ChevronDown size={17} />
                      </motion.span>
                    </div>
                  </button>

                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        style={{ overflow: 'hidden' }}
                      >
                        <div style={{ padding: '0 20px 20px', borderTop: '1px solid var(--border)' }}>
                          <div className="data-table-shell" style={{ marginTop: '14px' }}>
                            <table className="data-table">
                              <thead>
                                <tr>
                                  <th>Column</th>
                                  <th>Key</th>
                                  <th>Type</th>
                                  <th>Description</th>
                                </tr>
                              </thead>
                              <tbody>
                                {Object.entries(info.columns).map(([col, desc], colIdx) => {
                                  const isPk = colIdx === 0 && col.endsWith('_id');
                                  const isFk = colIdx > 0 && col.endsWith('_id');
                                  const typeInfo = inferTypeColor(desc);
                                  return (
                                    <tr key={col}>
                                      <td className="mono" style={{ fontWeight: 600 }}>{col}</td>
                                      <td>
                                        {isPk && (
                                          <Badge tone="primary">
                                            <KeyRound size={11} /> PK
                                          </Badge>
                                        )}
                                        {isFk && (
                                          <Badge tone="info">
                                            <KeyRound size={11} /> FK
                                          </Badge>
                                        )}
                                      </td>
                                      <td>
                                        <Badge tone={typeInfo.tone} caps>{typeInfo.label}</Badge>
                                      </td>
                                      <td className="wrap-cell" style={{ color: 'var(--text-muted)' }}>{desc}</td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>

                          {info.relations.length > 0 && (
                            <div style={{ marginTop: '14px', display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                              {info.relations.map((rel, rIdx) => (
                                <Chip key={rIdx}>
                                  <Link2 size={13} color="var(--primary)" />
                                  <span className="mono">{rel}</span>
                                </Chip>
                              ))}
                            </div>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
