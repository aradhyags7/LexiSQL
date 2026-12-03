import React, { useState, useMemo, useEffect } from 'react';
import {
  Search,
  Download,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Columns3,
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
} from 'lucide-react';
import { Badge, Button, Select, Tooltip } from './Primitives';
import { useToast } from './Toast';

interface DataTableProps {
  columns: string[];
  rows: Record<string, any>[];
  totalRowCount: number;
  title?: string;
}

export const DataTable: React.FC<DataTableProps> = ({
  columns,
  rows,
  totalRowCount,
  title = 'Query results',
}) => {
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [pageSize, setPageSize] = useState<number>(10);
  const [page, setPage] = useState<number>(1);
  const [hiddenCols, setHiddenCols] = useState<Set<string>>(new Set());
  const [colMenuOpen, setColMenuOpen] = useState(false);
  const [copiedCell, setCopiedCell] = useState<string | null>(null);

  useEffect(() => {
    setPage(1);
    setHiddenCols(new Set());
    setSortCol(null);
  }, [columns, rows]);

  const visibleColumns = useMemo(
    () => columns.filter((c) => !hiddenCols.has(c)),
    [columns, hiddenCols]
  );

  const filteredRows = useMemo(() => {
    if (!search.trim()) return rows;
    const term = search.toLowerCase();
    return rows.filter((row) =>
      columns.some((col) => String(row[col] ?? '').toLowerCase().includes(term))
    );
  }, [rows, columns, search]);

  const sortedRows = useMemo(() => {
    if (!sortCol) return filteredRows;
    return [...filteredRows].sort((a, b) => {
      const av = a[sortCol];
      const bv = b[sortCol];
      if (av === bv) return 0;
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      if (typeof av === 'number' && typeof bv === 'number') {
        return sortDir === 'asc' ? av - bv : bv - av;
      }
      const as = String(av);
      const bs = String(bv);
      return sortDir === 'asc' ? as.localeCompare(bs) : bs.localeCompare(as);
    });
  }, [filteredRows, sortCol, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const pagedRows = sortedRows.slice(startIdx, startIdx + pageSize);

  const handleSort = (col: string) => {
    if (sortCol === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(col);
      setSortDir('asc');
    }
    setPage(1);
  };

  const toggleCol = (col: string) => {
    setHiddenCols((prev) => {
      const next = new Set(prev);
      if (next.has(col)) {
        next.delete(col);
      } else if (visibleColumns.length > 1) {
        next.add(col);
      }
      return next;
    });
  };

  const handleExportCSV = () => {
    if (!sortedRows.length) return;
    const headers = visibleColumns.join(',');
    const csvBody = sortedRows
      .map((row) =>
        visibleColumns
          .map((col) => {
            const val = row[col] === null || row[col] === undefined ? '' : String(row[col]);
            return `"${val.replace(/"/g, '""')}"`;
          })
          .join(',')
      )
      .join('\n');
    const blob = new Blob([`${headers}\n${csvBody}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lexisql_results_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${sortedRows.length} rows to CSV`, 'success');
  };

  const copyCaseNumber = (val: string) => {
    navigator.clipboard.writeText(val);
    setCopiedCell(val);
    showToast(`Copied "${val}"`, 'info');
    setTimeout(() => setCopiedCell(null), 1500);
  };

  const isNumericColumn = (col: string) => {
    const sample = rows.find((r) => r[col] !== null && r[col] !== undefined)?.[col];
    return typeof sample === 'number' || /(^count$|_count$|_id$|_ms$|^rows)/i.test(col);
  };

  const isMonoColumn = (col: string) =>
    /case_number|id$|date|section_number|court_hall/i.test(col);

  const renderStatus = (val: any) => {
    const upper = String(val ?? '').toUpperCase();
    if (upper === 'DISPOSED' || upper === 'ALLOWED' || upper === 'QUASHED') {
      return <Badge tone="success" dot caps>{upper}</Badge>;
    }
    if (upper === 'PENDING' || upper === 'RESERVED_FOR_JUDGMENT') {
      return <Badge tone="warning" dot caps>{upper.replace(/_/g, ' ')}</Badge>;
    }
    if (upper === 'ADJOURNED' || upper === 'HEARING') {
      return <Badge tone="info" dot caps>{upper}</Badge>;
    }
    return <Badge tone="neutral" dot caps>{String(val ?? '—')}</Badge>;
  };

  const formatColHeader = (col: string) =>
    col.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <div className="ui-card" style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Table Toolbar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <h3 style={{ fontSize: 'var(--text-md)', fontWeight: 600 }}>{title}</h3>
          <Badge tone="neutral">
            <span className="mono">{sortedRows.length}</span> of <span className="mono">{totalRowCount}</span> rows
          </Badge>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <div className="ui-input-wrap" style={{ width: '220px' }}>
            <Search size={15} strokeWidth={1.75} className="ui-input-icon" />
            <input
              type="text"
              className="ui-input has-icon"
              style={{ minHeight: '36px' }}
              placeholder="Filter rows..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              aria-label="Filter table rows"
            />
          </div>

          {/* Column Visibility Menu */}
          <div style={{ position: 'relative' }}>
            <Tooltip content="Toggle visible columns">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setColMenuOpen((o) => !o)}
                aria-expanded={colMenuOpen}
                aria-label="Column visibility"
              >
                <Columns3 size={15} strokeWidth={1.75} />
                <span>Columns</span>
              </Button>
            </Tooltip>
            {colMenuOpen && (
              <div
                className="ui-card"
                style={{
                  position: 'absolute',
                  right: 0,
                  top: 'calc(100% + 6px)',
                  zIndex: 'var(--z-dropdown)',
                  padding: '10px',
                  minWidth: '200px',
                  boxShadow: 'var(--shadow-lg)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-subtle)', padding: '2px 6px' }}>
                  Visible columns
                </div>
                {columns.map((col) => {
                  const checked = !hiddenCols.has(col);
                  return (
                    <label
                      key={col}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '4px 6px',
                        borderRadius: '6px',
                        cursor: 'pointer',
                        fontSize: '13px',
                        color: 'var(--text)',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleCol(col)}
                        style={{ accentColor: 'var(--primary)' }}
                      />
                      <span className="mono" style={{ fontSize: '12px' }}>{col}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleExportCSV}
            disabled={sortedRows.length === 0}
          >
            <Download size={15} strokeWidth={1.75} />
            <span>Export CSV</span>
          </Button>
        </div>
      </div>

      {/* Table Body */}
      {pagedRows.length === 0 ? (
        <div
          style={{
            padding: '40px 16px',
            textAlign: 'center',
            color: 'var(--text-muted)',
            fontSize: 'var(--text-sm)',
            background: 'var(--surface-2)',
            borderRadius: 'var(--radius-sm)',
          }}
        >
          {totalRowCount === 0
            ? 'No records matched this query.'
            : 'No rows match your current filter.'}
        </div>
      ) : (
        <div className="data-table-shell">
          <div className="data-table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  {visibleColumns.map((col) => {
                    const numeric = isNumericColumn(col);
                    const activeSort = sortCol === col;
                    return (
                      <th
                        key={col}
                        className="sortable"
                        onClick={() => handleSort(col)}
                        style={{ textAlign: numeric ? 'right' : 'left' }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                          {formatColHeader(col)}
                          {activeSort ? (
                            sortDir === 'asc' ? <ArrowUp size={13} /> : <ArrowDown size={13} />
                          ) : (
                            <ArrowUpDown size={12} style={{ opacity: 0.45 }} />
                          )}
                        </span>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {pagedRows.map((row, rIdx) => (
                  <tr key={rIdx}>
                    {visibleColumns.map((col) => {
                      const val = row[col];
                      const numeric = isNumericColumn(col);
                      const mono = isMonoColumn(col);

                      if (col === 'status') {
                        return <td key={col}>{renderStatus(val)}</td>;
                      }

                      if (col === 'priority') {
                        const p = String(val ?? '').toUpperCase();
                        const tone = p === 'URGENT' ? 'danger' : p === 'HIGH' ? 'warning' : 'neutral';
                        return <td key={col}><Badge tone={tone} caps>{p || 'NORMAL'}</Badge></td>;
                      }

                      if (col === 'case_number' && val) {
                        const strVal = String(val);
                        const isCopied = copiedCell === strVal;
                        return (
                          <td key={col}>
                            <Tooltip content="Click to copy case number">
                              <button
                                type="button"
                                onClick={() => copyCaseNumber(strVal)}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '6px',
                                  background: 'var(--surface-2)',
                                  border: '1px solid var(--border)',
                                  borderRadius: '6px',
                                  padding: '2px 8px',
                                  fontFamily: 'var(--font-mono)',
                                  fontSize: '12.5px',
                                  fontWeight: 500,
                                  color: 'var(--text)',
                                  cursor: 'pointer',
                                }}
                              >
                                <span>{strVal}</span>
                                {isCopied ? (
                                  <Check size={12} color="var(--success)" />
                                ) : (
                                  <Copy size={11} color="var(--text-subtle)" />
                                )}
                              </button>
                            </Tooltip>
                          </td>
                        );
                      }

                      return (
                        <td
                          key={col}
                          className={col === 'case_summary' || col === 'case_title' ? 'wrap-cell' : undefined}
                          style={{
                            textAlign: numeric ? 'right' : 'left',
                            fontFamily: numeric || mono ? 'var(--font-mono)' : 'inherit',
                            fontSize: numeric || mono ? '13px' : 'var(--text-sm)',
                            color: val === null || val === undefined ? 'var(--text-subtle)' : 'var(--text)',
                            minWidth: col === 'case_summary' ? '260px' : col === 'case_title' ? '200px' : undefined,
                          }}
                          title={val !== null && val !== undefined ? String(val) : undefined}
                        >
                          {val === null || val === undefined || val === '' ? '—' : String(val)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Pagination Footer */}
      {sortedRows.length > 0 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            flexWrap: 'wrap',
            fontSize: 'var(--text-xs)',
            color: 'var(--text-muted)',
          }}
        >
          <div>
            Showing <span className="mono" style={{ color: 'var(--text)', fontWeight: 600 }}>{startIdx + 1}</span>
            –<span className="mono" style={{ color: 'var(--text)', fontWeight: 600 }}>{Math.min(startIdx + pageSize, sortedRows.length)}</span>{' '}
            of <span className="mono" style={{ color: 'var(--text)', fontWeight: 600 }}>{sortedRows.length}</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span>Rows per page</span>
              <Select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                style={{ minHeight: '32px', fontSize: '12px', padding: '0 28px 0 10px' }}
                aria-label="Rows per page"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
              </Select>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <Tooltip content="Previous page">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  iconOnly
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  aria-label="Previous page"
                >
                  <ChevronLeft size={15} />
                </Button>
              </Tooltip>
              <span className="mono" style={{ padding: '0 8px', color: 'var(--text)' }}>
                {safePage} / {totalPages}
              </span>
              <Tooltip content="Next page">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  iconOnly
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  aria-label="Next page"
                >
                  <ChevronRight size={15} />
                </Button>
              </Tooltip>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
