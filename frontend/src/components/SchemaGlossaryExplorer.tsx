import React, { useState } from 'react';
import { Database, BookOpen, Search, Table2, Link2, KeyRound } from 'lucide-react';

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

export const SchemaGlossaryExplorer: React.FC<SchemaGlossaryExplorerProps> = ({
  schema,
  glossary,
}) => {
  const [subTab, setSubTab] = useState<'glossary' | 'schema'>('glossary');
  const [glossarySearch, setGlossarySearch] = useState('');
  const [selectedTable, setSelectedTable] = useState<string>('cases');

  const filteredGlossary = glossary.filter(
    (item) =>
      item.term.toLowerCase().includes(glossarySearch.toLowerCase()) ||
      item.legal_definition.toLowerCase().includes(glossarySearch.toLowerCase()) ||
      item.synonyms.some((s) => s.toLowerCase().includes(glossarySearch.toLowerCase()))
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Sub-navigation & Search */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
        <div className="nav-tabs-pill-group">
          <button
            className={`nav-tab-btn ${subTab === 'glossary' ? 'active' : ''}`}
            onClick={() => setSubTab('glossary')}
          >
            <BookOpen size={16} />
            <span>LEGAL GLOSSARY // {glossary.length} CONCEPTS</span>
          </button>
          <button
            className={`nav-tab-btn ${subTab === 'schema' ? 'active' : ''}`}
            onClick={() => setSubTab('schema')}
          >
            <Database size={16} />
            <span>DATABASE SCHEMA // {schema ? Object.keys(schema.tables).length : 0} TABLES</span>
          </button>
        </div>

        {subTab === 'glossary' && (
          <div className="table-search-input-3d" style={{ width: '340px' }}>
            <Search size={15} color="var(--text-muted)" />
            <input
              type="text"
              placeholder="SEARCH DOMAIN CONCEPTS &amp; SYNONYMS..."
              value={glossarySearch}
              onChange={(e) => setGlossarySearch(e.target.value)}
            />
          </div>
        )}
      </div>

      {/* View 1: Legal Glossary */}
      {subTab === 'glossary' && (
        <div className="glossary-grid">
          {filteredGlossary.map((item, idx) => (
            <div key={idx} className="glossary-term-card-3d">
              <div className="glossary-term-header">
                <span className="glossary-term-title">"{item.term}"</span>
                <span className="chip-cat">DOMAIN SPEC</span>
              </div>

              {item.synonyms.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {item.synonyms.map((syn, sIdx) => (
                    <span
                      key={sIdx}
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: 'var(--radius-xs)',
                        background: 'var(--bg-canvas-subtle)',
                        border: '1px solid var(--border-glass)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      {syn}
                    </span>
                  ))}
                </div>
              )}

              <p className="glossary-definition-precision">{item.legal_definition}</p>

              {item.sql_mapping.sql_snippet && (
                <div style={{ marginTop: 'auto', paddingTop: '12px', borderTop: '1px solid var(--border-glass)' }}>
                  <div className="tech-label" style={{ marginBottom: '4px' }}>
                    SQL PREDICATE GROUNDING //
                  </div>
                  <div className="glossary-sql-tag-3d">{item.sql_mapping.sql_snippet}</div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* View 2: Schema Explorer */}
      {subTab === 'schema' && schema && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(250px, 290px) 1fr', gap: '22px' }}>
          {/* Table List */}
          <div className="glass-panel" style={{ padding: '20px' }}>
            <div className="tech-label" style={{ marginBottom: '14px' }}>
              RELATIONAL ENTITIES //
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {Object.entries(schema.tables).map(([tblName, info]) => (
                <button
                  key={tblName}
                  onClick={() => setSelectedTable(tblName)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '11px 16px',
                    background: selectedTable === tblName ? 'var(--btn-primary-gradient)' : 'var(--chip-bg)',
                    border: '1px solid',
                    borderColor: selectedTable === tblName ? 'transparent' : 'var(--chip-border)',
                    boxShadow: selectedTable === tblName ? 'var(--btn-primary-shadow)' : 'var(--chip-shadow)',
                    borderRadius: 'var(--radius-xs)',
                    color: selectedTable === tblName ? 'var(--btn-primary-text)' : 'var(--text-primary)',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.84rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'var(--transition)',
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
                    <Table2 size={16} />
                    {tblName}
                  </span>
                  <span
                    style={{
                      fontSize: '0.72rem',
                      opacity: selectedTable === tblName ? 0.9 : 0.6,
                    }}
                  >
                    {info.record_count} ROWS
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Table Details */}
          {schema.tables[selectedTable] && (
            <div className="glass-panel" style={{ padding: '26px' }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  marginBottom: '20px',
                  flexWrap: 'wrap',
                  gap: '14px',
                }}
              >
                <div>
                  <h3
                    style={{
                      fontFamily: 'var(--font-display)',
                      fontSize: '1.6rem',
                      fontWeight: 900,
                      letterSpacing: '-0.02em',
                      textTransform: 'uppercase',
                      color: 'var(--text-primary)',
                    }}
                  >
                    TABLE // <span style={{ fontFamily: 'var(--font-mono)' }}>{selectedTable}</span>
                  </h3>
                  <p
                    style={{
                      fontFamily: 'var(--font-plain)',
                      fontSize: '0.94rem',
                      fontWeight: 500,
                      color: 'var(--text-secondary)',
                      marginTop: '4px',
                    }}
                  >
                    {schema.tables[selectedTable].description}
                  </p>
                </div>
                <div
                  className="badge-status disposed"
                  style={{ padding: '6px 14px', fontSize: '0.78rem' }}
                >
                  {schema.tables[selectedTable].record_count} RECORDS SEEDED
                </div>
              </div>

              {/* Columns Table */}
              <div style={{ marginBottom: '24px' }}>
                <div className="tech-label" style={{ marginBottom: '8px' }}>
                  COLUMNS &amp; SCHEMA TYPES //
                </div>
                <div className="table-container-3d" style={{ margin: 0 }}>
                  <table className="legal-table">
                    <thead>
                      <tr>
                        <th>COLUMN NAME</th>
                        <th>DEFINITION / TYPE</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(schema.tables[selectedTable].columns).map(([col, desc]) => (
                        <tr key={col}>
                          <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 800, color: 'var(--text-primary)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              {col.endsWith('_id') ? (
                                <KeyRound size={13} color="var(--text-muted)" />
                              ) : null}
                              {col}
                            </div>
                          </td>
                          <td style={{ color: 'var(--text-secondary)' }}>{desc}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Foreign Key Relations */}
              {schema.tables[selectedTable].relations.length > 0 && (
                <div>
                  <div className="tech-label" style={{ marginBottom: '8px' }}>
                    FOREIGN KEY RELATIONAL LINKS //
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {schema.tables[selectedTable].relations.map((rel, rIdx) => (
                      <div
                        key={rIdx}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          background: 'var(--bg-canvas-subtle)',
                          padding: '9px 14px',
                          borderRadius: 'var(--radius-xs)',
                          fontSize: '0.84rem',
                          fontFamily: 'var(--font-mono)',
                          fontWeight: 600,
                          color: 'var(--text-secondary)',
                          border: '1px solid var(--border-glass)',
                          boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
                        }}
                      >
                        <Link2 size={15} />
                        <span>{rel}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
