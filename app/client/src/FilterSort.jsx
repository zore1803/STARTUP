import { useEffect, useRef, useState } from 'react';
import { Icon } from './shared.jsx';

// filters: [{ key, label, options: [[value, text, test]] }]  ·  sorts: [[value, text, compare]]
// The first option of each filter means "no filter"; the first sort is the default.
export function useFilterSort(filters, sorts) {
  const [picked, setPicked] = useState({});
  const [sort, setSort] = useState(sorts[0][0]);
  const apply = (list) => {
    const tests = filters
      .map((f) => f.options.find((o) => o[0] === picked[f.key])?.[2])
      .filter(Boolean);
    const compare = sorts.find((s) => s[0] === sort)?.[2];
    const result = list.filter((x) => tests.every((t) => t(x)));
    return compare ? [...result].sort(compare) : result;
  };
  const active = filters.filter((f) => picked[f.key] && picked[f.key] !== f.options[0][0]).length;
  return { apply, controls: { filters, sorts, picked, setPicked, sort, setSort, active } };
}

function Dropdown({ label, icon, highlight, children }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e) => !box.current.contains(e.target) && setOpen(false);
    const escape = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [open]);
  return (
    <div className="dd" ref={box}>
      <button type="button" className={'dd-btn' + (highlight ? ' active' : '')} aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon d={icon} />{label}
      </button>
      {open && <div className="dd-panel">{children(() => setOpen(false))}</div>}
    </div>
  );
}

export default function FilterSort({ filters, sorts, picked, setPicked, sort, setSort, active, onChange }) {
  const changed = () => onChange?.();
  return (
    <>
      {filters.length > 0 && (
        <Dropdown label={<>Filter{active > 0 && <em>{active}</em>}</>} icon="M4 6h16M7 12h10M10 18h4" highlight={active > 0}>
          {() => (
            <>
              {filters.map((f) => (
                <div className="dd-group" key={f.key}>
                  <span>{f.label}</span>
                  <div className="chips">
                    {f.options.map(([value, text]) => {
                      const on = (picked[f.key] || f.options[0][0]) === value;
                      return <button type="button" key={value} className={on ? 'on' : ''} aria-pressed={on} onClick={() => { setPicked({ ...picked, [f.key]: value }); changed(); }}>{text}</button>;
                    })}
                  </div>
                </div>
              ))}
              {active > 0 && <button type="button" className="dd-clear" onClick={() => { setPicked({}); changed(); }}>Clear filters</button>}
            </>
          )}
        </Dropdown>
      )}
      <Dropdown label="Sort" icon="M7 4v16M4 17l3 3 3-3M17 20V4M14 7l3-3 3 3" highlight={sort !== sorts[0][0]}>
        {(close) => sorts.map(([value, text]) => (
          <button type="button" key={value} className={'dd-item' + (sort === value ? ' on' : '')} aria-pressed={sort === value} onClick={() => { setSort(value); changed(); close(); }}>
            {text}{sort === value && <b>✓</b>}
          </button>
        ))}
      </Dropdown>
    </>
  );
}
