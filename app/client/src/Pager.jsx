import { useState } from 'react';

// Splits a list into pages. `resetKey` sends you back to page 1 when search or filters change.
export function usePaged(list, perPage, resetKey) {
  const [state, setState] = useState({ page: 0, key: resetKey });
  const pages = Math.max(1, Math.ceil(list.length / perPage));
  const page = state.key === resetKey ? Math.min(state.page, pages - 1) : 0;
  const start = page * perPage;
  const shown = list.slice(start, start + perPage);
  const go = (p) => setState({ page: p, key: resetKey });
  return { shown, start, pager: { page, pages, go, start, count: shown.length, total: list.length } };
}

// Page numbers to show: first, last and the neighbours of the current page.
const numbers = (page, pages) => {
  const wanted = [...new Set([0, page - 1, page, page + 1, pages - 1])].filter((p) => p >= 0 && p < pages).sort((a, b) => a - b);
  return wanted.flatMap((p, i) => (i && p - wanted[i - 1] > 1 ? ['gap' + p, p] : [p]));
};

export default function Pager({ page, pages, go, start, count, total }) {
  if (!total) return null;
  return (
    <nav className="pager" aria-label="Pages">
      <span className="label">Showing {start + 1}–{start + count} of {total}</span>
      {pages > 1 && (
        <div>
          <button disabled={page === 0} onClick={() => go(page - 1)} aria-label="Previous page">‹</button>
          {numbers(page, pages).map((p) => (typeof p === 'string'
            ? <span key={p}>…</span>
            : <button key={p} className={p === page ? 'on' : ''} aria-current={p === page ? 'page' : undefined} onClick={() => go(p)}>{p + 1}</button>))}
          <button disabled={page === pages - 1} onClick={() => go(page + 1)} aria-label="Next page">›</button>
        </div>
      )}
    </nav>
  );
}
