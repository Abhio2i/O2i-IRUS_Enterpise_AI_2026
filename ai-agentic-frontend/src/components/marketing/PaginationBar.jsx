import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * Reusable pagination footer bar for tables and card grids.
 */
export const PaginationBar = ({
  page,
  pageSize,
  totalItems,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [12, 24, 48],
  itemLabel = 'items',
}) => {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const end = Math.min(totalItems, safePage * pageSize);

  const getPageNumbers = () => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages = [1];
    const left = Math.max(2, safePage - 1);
    const right = Math.min(totalPages - 1, safePage + 1);
    if (left > 2) pages.push('...');
    for (let p = left; p <= right; p++) pages.push(p);
    if (right < totalPages - 1) pages.push('...');
    pages.push(totalPages);
    return pages;
  };

  if (totalItems === 0) return null;

  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 10,
        padding: '12px 16px',
        marginTop: 12,
        borderTop: '1px solid var(--border-subtle)',
        fontSize: 12,
        color: 'var(--text-muted)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <span>
          Showing <strong>{start}–{end}</strong> of <strong>{totalItems}</strong> {itemLabel}
        </span>
        {onPageSizeChange && (
          <select
            className="input"
            style={{ width: 98, height: 28, fontSize: 11.5, padding: '2px 6px' }}
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            title="Items per page"
          >
            {pageSizeOptions.map((n) => (
              <option key={n} value={n}>{n} / page</option>
            ))}
          </select>
        )}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
        <button
          type="button"
          className="btn btn-xs btn-ghost"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}
        >
          <ChevronLeft size={13} /> Prev
        </button>

        {getPageNumbers().map((p, idx) =>
          p === '...' ? (
            <span key={`dots-${idx}`} style={{ padding: '0 4px' }}>…</span>
          ) : (
            <button
              key={p}
              type="button"
              className={`btn btn-xs ${p === safePage ? 'btn-solid' : 'btn-ghost'}`}
              style={p === safePage ? { background: '#2563eb', color: '#fff', border: 'none', minWidth: 28 } : { minWidth: 28 }}
              onClick={() => onPageChange(p)}
            >
              {p}
            </button>
          )
        )}

        <button
          type="button"
          className="btn btn-xs btn-ghost"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}
        >
          Next <ChevronRight size={13} />
        </button>
      </div>
    </div>
  );
};
