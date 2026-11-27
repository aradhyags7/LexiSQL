import { useState, useEffect } from 'react';
import {
  Scale,
  Sparkles,
  BarChart3,
  BookOpen,
  Sun,
  Moon,
  FileCheck2,
  Database,
  Terminal,
  Mic,
} from 'lucide-react';
import { QueryConsole } from './components/QueryConsole';
import { ResultView } from './components/ResultView';
import { ResearchDashboard } from './components/ResearchDashboard';
import { SchemaGlossaryExplorer } from './components/SchemaGlossaryExplorer';
import { StenographyStudio } from './components/StenographyStudio';

const API_BASE = 'http://127.0.0.1:8000';

export function App() {
  const [activeTab, setActiveTab] = useState<'console' | 'research' | 'schema' | 'stenography'>('console');
  const [question, setQuestion] = useState('Show all disposed cases');
  const [useGlossary, setUseGlossary] = useState(true);
  const [modelChoice, setModelChoice] = useState('auto');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    return (localStorage.getItem('lexisql_theme') as 'light' | 'dark') || 'light';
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
    : 4842;

  const totalCases = health?.table_counts?.cases || 600;
  const totalJudges = health?.table_counts?.judges || 24;
  const totalCourts = health?.table_counts?.courts || 10;

  return (
    <div className="app-container">
      {/* 3D Precision Architectural Header (Porsche / GTA 6 Glass) */}
      <header className="app-header">
        <div className="brand-section">
          <div className="brand-icon-box" title="LexiSQL — High Performance Legal NL2SQL Engine">
            <Terminal size={22} strokeWidth={2.6} />
          </div>
          <div className="brand-title-wrap">
            <div className="brand-title">
              <span>LEXISQL</span>
              <span className="brand-badge">PRO // V1.0</span>
            </div>
            <div className="brand-tagline-tech">
              PRECISION NL2SQL &bull; RAG DOMAIN GROUNDING
            </div>
          </div>
        </div>

        {/* 3D Segmented Navigation */}
        <nav className="nav-tabs-pill-group">
          <button
            className={`nav-tab-btn ${activeTab === 'console' ? 'active' : ''}`}
            onClick={() => setActiveTab('console')}
          >
            <Sparkles size={16} />
            QUERY CONSOLE
          </button>
          <button
            className={`nav-tab-btn ${activeTab === 'research' ? 'active' : ''}`}
            onClick={() => setActiveTab('research')}
          >
            <BarChart3 size={16} />
            ABLATION LAB
          </button>
          <button
            className={`nav-tab-btn ${activeTab === 'schema' ? 'active' : ''}`}
            onClick={() => setActiveTab('schema')}
          >
            <BookOpen size={16} />
            SCHEMA &amp; GLOSSARY
          </button>
          <button
            className={`nav-tab-btn ${activeTab === 'stenography' ? 'active' : ''}`}
            onClick={() => setActiveTab('stenography')}
          >
            <Mic size={16} />
            AI STENOGRAPHY
          </button>
        </nav>

        {/* System Telemetry & Theme Switcher */}
        <div className="header-actions">
          <div className="status-pill" title="Live SQLite Judicial Database Connection">
            <span className="status-dot-pulse"></span>
            <span>
              {health?.database === 'connected'
                ? `SYS.ONLINE // ${totalRecords.toLocaleString()} ROWS`
                : 'SYS.INITIALIZING...'}
            </span>
          </div>

          <button
            className="theme-toggle-btn"
            onClick={toggleTheme}
            title={theme === 'light' ? 'Switch to Obsidian Carbon (Dark)' : 'Switch to Chalk Ivory (Light)'}
            aria-label="Toggle Theme"
          >
            {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
          </button>
        </div>
      </header>

      {/* 3D Telemetry Cockpit Strip */}
      <section className="hero-motto-strip">
        <div className="motto-left">
          <div className="motto-primary-line">
            HIGH-PRECISION NATURAL LANGUAGE TO JUDICIAL SQL
          </div>
          <div className="motto-sub-line">
            <span>ENGINE STATUS: OPERATIONAL</span>
            <span>&bull;</span>
            <span>DOMAIN RAG: GROUNDED</span>
            <span>&bull;</span>
            <span>EXECUTION LATENCY: &lt; 1 MS</span>
          </div>
        </div>
        <div className="quick-stats-pills">
          <div className="stat-chip-3d" title="Total Seeded Cases">
            <FileCheck2 size={15} />
            <span>CASES: <strong>{totalCases}</strong></span>
          </div>
          <div className="stat-chip-3d" title="Presiding Judicial Officers">
            <Scale size={15} />
            <span>JUDGES: <strong>{totalJudges}</strong></span>
          </div>
          <div className="stat-chip-3d" title="High Courts, Tribunals & Apex Courts">
            <Database size={15} />
            <span>COURTS: <strong>{totalCourts}</strong></span>
          </div>
        </div>
      </section>

      {/* Main Content Area */}
      <main>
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

            {result && <ResultView data={result} />}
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
      </main>
    </div>
  );
}

export default App;
