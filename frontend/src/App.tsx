import { useState, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { FileText, Scale, Landmark, ChevronRight } from 'lucide-react';
import { TopNav, type NavTab } from './components/TopNav';
import { QueryConsole } from './components/QueryConsole';
import { ResultView } from './components/ResultView';
import { ResearchDashboard } from './components/ResearchDashboard';
import { SchemaGlossaryExplorer } from './components/SchemaGlossaryExplorer';
import { StenographyStudio } from './components/StenographyStudio';

const API_BASE = 'http://127.0.0.1:8000';

const PAGE_META: Record<NavTab, { title: string; subtitle: string; section: string }> = {
  console: {
    title: 'Query Console',
    subtitle: 'Translate natural language questions into validated SQLite queries grounded in Indian judicial terminology.',
    section: 'Workspace',
  },
  research: {
    title: 'Ablation Lab',
    subtitle: 'Compare Schema-Only baseline retrieval against Domain Glossary RAG across 19 standardized legal queries.',
    section: 'Evaluation',
  },
  schema: {
    title: 'Schema & Glossary',
    subtitle: 'Explore the 28-term legal domain dictionary and the 7-table relational SQLite architecture.',
    section: 'Reference',
  },
  stenography: {
    title: 'AI Stenography',
    subtitle: 'Dictate court inquiries aloud or simulate real-time oral order ingestion into structured case records.',
    section: 'Voice Input',
  },
};

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('console');
  const [question, setQuestion] = useState('Show all disposed cases');
  const [useGlossary, setUseGlossary] = useState(true);
  const [modelChoice, setModelChoice] = useState('auto');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('lexisql_theme');
    if (saved === 'light' || saved === 'dark') return saved;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  // System & Research state
  const [health, setHealth] = useState<any>(null);
  const [sampleCategories, setSampleCategories] = useState<any[]>([]);
  const [schemaData, setSchemaData] = useState<any>(null);
  const [glossaryData, setGlossaryData] = useState<any[]>([]);
  const [benchmarkReport, setBenchmarkReport] = useState<any>(null);
  const [isBenchmarking, setIsBenchmarking] = useState(false);
  const [queryHistory, setQueryHistory] = useState<string[]>([]);

  // Apply theme to document
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('lexisql_theme', theme);
  }, [theme]);

  // Initial data loading
  useEffect(() => {
    fetchHealth();
    fetchSampleQueries();
    fetchSchema();
    fetchGlossary();
    runBenchmark();
    executeInitialQuery();
  }, []);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  const fetchHealth = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/health`);
      if (res.ok) setHealth(await res.json());
    } catch (e) {
      console.error('Health fetch error:', e);
    }
  };

  const fetchSampleQueries = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/sample-queries`);
      if (res.ok) setSampleCategories(await res.json());
    } catch (e) {
      console.error('Samples fetch error:', e);
    }
  };

  const fetchSchema = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/schema`);
      if (res.ok) setSchemaData(await res.json());
    } catch (e) {
      console.error('Schema fetch error:', e);
    }
  };

  const fetchGlossary = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/glossary`);
      if (res.ok) {
        const data = await res.json();
        setGlossaryData(data.terms || []);
      }
    } catch (e) {
      console.error('Glossary fetch error:', e);
    }
  };

  const runBenchmark = async () => {
    setIsBenchmarking(true);
    try {
      const res = await fetch(`${API_BASE}/api/benchmark/run`, { method: 'POST' });
      if (res.ok) setBenchmarkReport(await res.json());
    } catch (e) {
      console.error('Benchmark fetch error:', e);
    } finally {
      setIsBenchmarking(false);
    }
  };

  const executeQuery = async (queryText = question, glossaryToggle = useGlossary) => {
    if (!queryText.trim()) return;
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/query`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: queryText,
          use_glossary: glossaryToggle,
          model_choice: modelChoice,
        }),
      });
      const data = await res.json();
      setResult(data);

      setQueryHistory((prev) => {
        const filtered = prev.filter((q) => q !== queryText);
        return [queryText, ...filtered].slice(0, 6);
      });
    } catch (e: any) {
      setResult({
        success: false,
        question: queryText,
        generated_sql: '',
        summary: `Network / Server Error: ${e.message}. Backend API: ${API_BASE}`,
        columns: [],
        rows: [],
        row_count: 0,
        error: e.message,
        total_latency_ms: 0,
      });
    } finally {
      setLoading(false);
    }
  };

  const executeInitialQuery = async () => {
    await executeQuery('Show all disposed cases', true);
  };

  const totalRecords = health?.table_counts
    ? Object.values(health.table_counts as Record<string, number>).reduce((a, b) => a + b, 0)
    : 4876;

  const totalCases = health?.table_counts?.cases || 600;
  const totalJudges = health?.table_counts?.judges || 24;
  const totalCourts = health?.table_counts?.courts || 10;
  const meta = PAGE_META[activeTab];

  return (
    <div className="app-shell">
      <TopNav
        activeTab={activeTab}
        onTabChange={setActiveTab}
        isOnline={health?.database === 'connected'}
        totalRecords={totalRecords}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      <main className="app-main">
        {/* Page Header & Breadcrumb */}
        <div className="page-header">
          <div className="breadcrumb" aria-label="Breadcrumb">
            <span>LexiSQL</span>
            <ChevronRight size={13} />
            <span>{meta.section}</span>
            <ChevronRight size={13} />
            <span style={{ color: 'var(--text)' }}>{meta.title}</span>
          </div>
          <div className="page-header-row">
            <div>
              <h1 className="page-title">{meta.title}</h1>
              <p className="page-subtitle">{meta.subtitle}</p>
            </div>
          </div>
        </div>

        {/* Compact Stats Row on Query Console */}
        {activeTab === 'console' && (
          <div className="stats-strip">
            <div className="compact-stat">
              <div className="compact-stat-icon">
                <FileText size={18} strokeWidth={1.75} />
              </div>
              <div>
                <div className="compact-stat-label">Seeded cases</div>
                <div className="compact-stat-value">{totalCases.toLocaleString()}</div>
              </div>
            </div>
            <div className="compact-stat">
              <div className="compact-stat-icon">
                <Scale size={18} strokeWidth={1.75} />
              </div>
              <div>
                <div className="compact-stat-label">Presiding judges</div>
                <div className="compact-stat-value">{totalJudges}</div>
              </div>
            </div>
            <div className="compact-stat">
              <div className="compact-stat-icon">
                <Landmark size={18} strokeWidth={1.75} />
              </div>
              <div>
                <div className="compact-stat-label">Courts &amp; tribunals</div>
                <div className="compact-stat-value">{totalCourts}</div>
              </div>
            </div>
          </div>
        )}

        {/* Smooth Page Transitions */}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          >
            {activeTab === 'console' && (
              <>
                <QueryConsole
                  question={question}
                  setQuestion={setQuestion}
                  onExecute={() => executeQuery(question, useGlossary)}
                  loading={loading}
                  useGlossary={useGlossary}
                  setUseGlossary={(val) => {
                    setUseGlossary(val);
                    executeQuery(question, val);
                  }}
                  modelChoice={modelChoice}
                  setModelChoice={setModelChoice}
                  sampleCategories={sampleCategories}
                  queryHistory={queryHistory}
                />

                <ResultView
                  data={result}
                  loading={loading}
                  onRetry={() => executeQuery(question, useGlossary)}
                />
              </>
            )}

            {activeTab === 'research' && (
              <ResearchDashboard
                report={benchmarkReport}
                onRunBenchmark={runBenchmark}
                isRunning={isBenchmarking}
              />
            )}

            {activeTab === 'schema' && (
              <SchemaGlossaryExplorer schema={schemaData} glossary={glossaryData} />
            )}

            {activeTab === 'stenography' && (
              <StenographyStudio
                onRunQuery={(q) => {
                  setQuestion(q);
                  executeQuery(q, useGlossary);
                  setActiveTab('console');
                }}
                loading={loading}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}

export default App;
