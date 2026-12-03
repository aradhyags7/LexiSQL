import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CheckCircle2,
  Clock,
  Database,
  Cpu,
  FileText,
  Zap,
  ChevronDown,
  AlertTriangle,
  RotateCcw,
  Terminal,
  Code2,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  Chip,
  CodeBlock,
  DataTable,
  EmptyState,
  MetricCard,
  Skeleton,
} from './ui';

interface ResultViewProps {
  data: {
    success: boolean;
    question: string;
    generated_sql: string;
    summary: string;
    columns: string[];
    rows: any[];
    row_count: number;
    error?: string;
    retrieval?: {
      use_glossary: boolean;
      retrieval_time_ms: number;
      selected_tables: string[];
      glossary_matches: { term: string; definition: string; sql_snippet: string }[];
    };
    generation?: {
      engine_used: string;
      generation_time_ms: number;
      prompt_tokens_est: number;
      relational_algebra?: string;
    };
    execution?: {
      execution_time_ms: number;
      query_plan?: {
        steps: string[];
        used_indexes: string[];
        table_scans: string[];
        index_utilization_pct: number;
        has_index_hit: boolean;
        is_efficient: boolean;
      };
    };
    total_latency_ms: number;
  } | null;
  loading?: boolean;
  onRetry?: () => void;
}

const staggerItem = (delay: number) => ({
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.22, delay, ease: [0.16, 1, 0.3, 1] as const },
});

export const ResultView: React.FC<ResultViewProps> = ({ data, loading = false, onRetry }) => {
  const [showPlan, setShowPlan] = useState(false);
  const [showTechnical, setShowTechnical] = useState(false);

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '24px' }}>
        <Card>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <Skeleton width="35%" height={18} />
            <Skeleton width="80%" height={22} />
          </div>
        </Card>
        <Card>
          <Skeleton width="100%" height={120} />
        </Card>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
          {[1, 2, 3, 4, 5].map((i) => (
            <Card key={i} style={{ padding: '16px' }}>
              <Skeleton width="60%" height={14} />
              <div style={{ height: 8 }} />
              <Skeleton width="45%" height={26} />
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div style={{ marginTop: '24px' }}>
        <EmptyState
          icon={<Terminal size={22} strokeWidth={1.75} />}
          title="Ready to query judicial records"
          description="Type a natural language question above or select a benchmark template to generate SQL and inspect live court records."
        />
      </div>
    );
  }

  if (data.error || !data.success) {
    return (
      <motion.div {...staggerItem(0)} style={{ marginTop: '24px' }}>
        <Card
          style={{
            background: 'var(--danger-soft)',
            borderColor: 'var(--danger-border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
            <AlertTriangle size={20} color="var(--danger)" style={{ marginTop: 2, flexShrink: 0 }} />
            <div>
              <div style={{ fontWeight: 600, color: 'var(--danger-text)', fontSize: 'var(--text-md)' }}>
                Query execution failed
              </div>
              <div className="mono" style={{ fontSize: 'var(--text-sm)', color: 'var(--danger-text)', marginTop: 4 }}>
                {data.error || data.summary}
              </div>
            </div>
          </div>
          {onRetry && (
            <Button type="button" variant="secondary" size="sm" onClick={onRetry}>
              <RotateCcw size={14} />
              <span>Retry</span>
            </Button>
          )}
        </Card>
      </motion.div>
    );
  }

  const queryPlan = data.execution?.query_plan;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', marginTop: '24px' }}>
      {/* a) Result Summary Banner */}
      <motion.div {...staggerItem(0)}>
        <Card
          style={{
            padding: '16px 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            flexWrap: 'wrap',
            background: 'var(--surface)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flex: 1, minWidth: '240px' }}>
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: 'var(--radius-sm)',
                background: 'var(--success-soft)',
                color: 'var(--success-text)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <CheckCircle2 size={20} strokeWidth={1.75} />
            </div>
            <div>
              <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--success-text)' }}>
                Retrieved {data.row_count} {data.row_count === 1 ? 'record' : 'records'}
              </div>
              <div style={{ fontSize: 'var(--text-base)', fontWeight: 500, color: 'var(--text)', marginTop: 2 }}>
                {data.summary}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowTechnical((v) => !v)}
              aria-expanded={showTechnical}
            >
              <Code2 size={14} strokeWidth={1.75} />
              <span>{showTechnical ? 'Hide SQL & metrics' : 'SQL & metrics'}</span>
            </Button>
          </div>
        </Card>
      </motion.div>

      {/* Technical DBMS Details (Hidden by default for Lawyers/Judges) */}
      <AnimatePresence initial={false}>
        {showTechnical && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            style={{ overflow: 'hidden', display: 'flex', flexDirection: 'column', gap: '16px' }}
          >
            {/* b) Generated SQL Code Block */}
            <CodeBlock
              code={data.generated_sql}
              title={`Generated SQL · ${data.generation?.engine_used || 'Knowledge Engine'}`}
            />

            {/* c) 5 Metric Cards Strip */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))',
                gap: '12px',
              }}
            >
              <MetricCard
                icon={<Clock size={14} strokeWidth={1.75} />}
                label="Total latency"
                value={`${data.total_latency_ms} ms`}
                tooltip="End-to-end RAG retrieval, SQL synthesis, and execution time"
              />
              <MetricCard
                icon={<Database size={14} strokeWidth={1.75} />}
                label="DB exec"
                value={`${data.execution?.execution_time_ms ?? 0} ms`}
                tooltip="SQLite query execution duration"
              />
              <MetricCard
                icon={<Cpu size={14} strokeWidth={1.75} />}
                label="RAG retrieval"
                value={`${data.retrieval?.retrieval_time_ms ?? 0} ms`}
                tooltip="Time spent retrieving relevant schema tables and legal glossary concepts"
              />
              <MetricCard
                icon={<FileText size={14} strokeWidth={1.75} />}
                label="Row count"
                value={data.row_count}
                tooltip="Total matching records returned by SQLite"
              />
              <MetricCard
                icon={<Zap size={14} strokeWidth={1.75} />}
                label="Query plan"
                value={queryPlan?.has_index_hit ? 'Index hit' : 'Table scan'}
                badge={
                  queryPlan ? (
                    <Badge tone={queryPlan.has_index_hit ? 'success' : 'warning'} caps>
                      {queryPlan.has_index_hit ? '100%' : 'Scan'}
                    </Badge>
                  ) : undefined
                }
                tooltip="SQLite EXPLAIN QUERY PLAN index utilization"
              />
            </div>

            {/* d) Grounded Legal Concepts */}
            {data.retrieval?.glossary_matches && data.retrieval.glossary_matches.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-subtle)' }}>
                  Grounded concepts:
                </span>
                {data.retrieval.glossary_matches.map((g, i) => (
                  <Chip key={i}>
                    <span style={{ color: 'var(--primary)', fontWeight: 600 }}>&ldquo;{g.term}&rdquo;</span>
                    <span style={{ color: 'var(--text-subtle)' }}>&rarr;</span>
                    <span className="mono" style={{ color: 'var(--text)' }}>{g.sql_snippet}</span>
                  </Chip>
                ))}
              </div>
            )}

            {/* e) Explain Plan Accordion */}
            {queryPlan && (
              <div className="ui-card" style={{ padding: 0, overflow: 'hidden' }}>
                <button
                  type="button"
                  onClick={() => setShowPlan((s) => !s)}
                  aria-expanded={showPlan}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px 18px',
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text)',
                    fontSize: 'var(--text-sm)',
                    fontWeight: 500,
                    cursor: 'pointer',
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                    <Zap size={15} strokeWidth={1.75} color="var(--primary)" />
                    <span>SQLite Explain Query Plan</span>
                    <Badge tone="neutral">{queryPlan.steps.length} steps</Badge>
                  </span>
                  <motion.span
                    animate={{ rotate: showPlan ? 180 : 0 }}
                    transition={{ duration: 0.18 }}
                    style={{ display: 'inline-flex', color: 'var(--text-subtle)' }}
                  >
                    <ChevronDown size={16} />
                  </motion.span>
                </button>

                <AnimatePresence initial={false}>
                  {showPlan && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                      style={{ overflow: 'hidden' }}
                    >
                      <div
                        style={{
                          padding: '12px 18px 16px',
                          borderTop: '1px solid var(--border)',
                          background: 'var(--surface-2)',
                        }}
                      >
                        <ul
                          className="mono"
                          style={{
                            margin: 0,
                            paddingLeft: '18px',
                            fontSize: '12.5px',
                            color: 'var(--text-muted)',
                            lineHeight: 1.65,
                          }}
                        >
                          {queryPlan.steps.map((step, idx) => (
                            <li key={idx}>{step}</li>
                          ))}
                        </ul>
                        {data.generation?.relational_algebra && (
                          <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid var(--border)' }}>
                            <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-subtle)', marginBottom: '4px' }}>
                              Relational algebra equivalent
                            </div>
                            <code
                              className="mono"
                              style={{ fontSize: '12.5px', color: 'var(--primary)', wordBreak: 'break-word' }}
                            >
                              {data.generation.relational_algebra}
                            </code>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* f) Interactive Data Table (Always Visible) */}
      <motion.div {...staggerItem(0.06)}>
        <DataTable
          columns={data.columns}
          rows={data.rows}
          totalRowCount={data.row_count}
          title="Case records"
        />
      </motion.div>
    </div>
  );
};
