import { useRef, useState } from "react";
import { roman } from "./moon.js";
import { cardNamed, cardSrc } from "./deck.js";

// ══════════════════════════════════════════════════════════════
//  Spreads of one's own: a cloth to lay the places out on, and
//  the same cloth again when a reading is made or reread.
//
//  A spread is { id, label, note, positions, ts, updatedAt }; each
//  position is { name, ask, x, y }, x and y being its place on the
//  cloth. The order of positions is the order the cards are drawn.
// ══════════════════════════════════════════════════════════════

const COLS = 7, ROWS = 5;
const at = (list, x, y) => list.findIndex(p => p.x === x && p.y === y);

const clothStyle = (cols, rows) => ({
  aspectRatio: `${cols * 0.66} / ${rows}`, maxWidth: cols * 78,
  gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
});

// A laid spread, cropped to the places in use. places: [{ name, x, y, card, reversed }]
export function SpreadCloth({ places, theme }) {
  const xs = places.map(p => p.x), ys = places.map(p => p.y);
  const x0 = Math.min(...xs), y0 = Math.min(...ys);
  const cols = Math.max(...xs) - x0 + 1, rows = Math.max(...ys) - y0 + 1;
  return (
    <div className="cloth laid" style={clothStyle(cols, rows)} role="img"
      aria-label={places.map((p, i) => `${i + 1}, ${p.name}${p.card ? `: ${p.card}${p.reversed ? " reversed" : ""}` : ""}`).join("; ")}>
      {places.map((p, i) => {
        const c = cardNamed(p.card);
        return (
          <div key={i} className={`cloth-card ${c ? "faced" : ""}`} title={p.name} style={{ gridColumn: p.x - x0 + 1, gridRow: p.y - y0 + 1 }}>
            <span className="cloth-num">{roman(i + 1)}</span>
            {c && <img src={cardSrc(c, theme)} alt="" className={p.reversed ? "reversed" : ""} />}
          </div>
        );
      })}
    </div>
  );
}

let nextKey = 0;
const place = (x, y) => ({ key: ++nextKey, name: "", ask: "", x, y });

// onSave(spread, order): order[i] is where place i stood before the edit, or -1 if it is new
export function SpreadMaker({ spread, onSave, onDelete, onCancel }) {
  const [label, setLabel] = useState(spread?.label || "");
  const [note, setNote] = useState(spread?.note || "");
  const [places, setPlaces] = useState(() => spread
    ? spread.positions.map((p, i) => ({ ...p, key: ++nextKey, was: i }))
    : [place(2, 2), place(3, 2), place(4, 2)]);
  const [drag, setDrag] = useState(null); // { i, x0, y0, dx, dy }
  const cloth = useRef(null), names = useRef({});

  const edit = (i, patch) => setPlaces(ps => ps.map((p, j) => j === i ? { ...p, ...patch } : p));
  const layAt = (x, y) => setPlaces(ps => at(ps, x, y) >= 0 ? ps : [...ps, place(x, y)]);
  const layNext = () => {
    // The nearest free place to the middle of the cloth
    const free = [];
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (at(places, x, y) < 0) free.push([x, y]);
    free.sort((a, b) => Math.hypot(a[0] - 3, a[1] - 2) - Math.hypot(b[0] - 3, b[1] - 2));
    if (free.length) layAt(...free[0]);
  };
  // Moving onto another card trades places with it
  const move = (i, x, y) => {
    x = Math.max(0, Math.min(COLS - 1, x)); y = Math.max(0, Math.min(ROWS - 1, y));
    setPlaces(ps => {
      const there = at(ps, x, y);
      return ps.map((p, j) => j === i ? { ...p, x, y } : j === there ? { ...p, x: ps[i].x, y: ps[i].y } : p);
    });
  };
  const reorder = (i, by) => setPlaces(ps => {
    const next = [...ps];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    return next;
  });

  const drop = (e) => {
    if (!drag) return;
    setDrag(null);
    if (Math.hypot(drag.dx, drag.dy) < 6) { names.current[places[drag.i].key]?.focus(); return; }
    const box = cloth.current.getBoundingClientRect();
    move(drag.i, Math.floor((e.clientX - box.left) / box.width * COLS), Math.floor((e.clientY - box.top) / box.height * ROWS));
  };
  const nudge = (e, i) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (step) { e.preventDefault(); move(i, places[i].x + step[0], places[i].y + step[1]); }
    else if (e.key === "Enter") { e.preventDefault(); names.current[places[i].key]?.focus(); }
  };

  const save = () => {
    const now = Date.now();
    onSave({
      ...spread, label: label.trim(), note: note.trim(), ts: spread?.ts || now, updatedAt: now,
      positions: places.map((p, i) => ({ name: p.name.trim() || `Card ${i + 1}`, ask: p.ask.trim(), x: p.x, y: p.y })),
    }, places.map(p => p.was ?? -1));
  };

  return (
    <div className="page">
      <div className="form-section">
        <label className="form-label" htmlFor="spread-name">Its name</label>
        <input id="spread-name" className="q-input" maxLength={60} placeholder="What is this spread called?" value={label} onChange={e => setLabel(e.target.value)} />
      </div>
      <div className="form-section">
        <label className="form-label" htmlFor="spread-note">What it's for</label>
        <input id="spread-note" className="card-input" placeholder="When would you reach for it? (optional)" value={note} onChange={e => setNote(e.target.value)} />
      </div>

      <div className="form-section">
        <span className="form-label">The cloth</span>
        <p className="h-note cloth-hint">Tap an empty place to lay a card there. Drag a card to move it.</p>
        <div className="cloth making" ref={cloth} style={clothStyle(COLS, ROWS)}>
          {Array.from({ length: COLS * ROWS }, (_, n) => {
            const x = n % COLS, y = Math.floor(n / COLS);
            return at(places, x, y) < 0 && (
              <button key={`${x}-${y}`} type="button" className="cloth-gap" tabIndex={-1} style={{ gridColumn: x + 1, gridRow: y + 1 }}
                aria-label={`Lay a card at row ${y + 1}, column ${x + 1}`} onClick={() => layAt(x, y)} />
            );
          })}
          {places.map((p, i) => (
            <button key={p.key} type="button" className={`cloth-card ${drag?.i === i ? "held" : ""}`}
              style={{ gridColumn: p.x + 1, gridRow: p.y + 1, transform: drag?.i === i ? `translate(${drag.dx}px, ${drag.dy}px)` : undefined }}
              aria-label={`Card ${i + 1}${p.name ? `, ${p.name}` : ""}: row ${p.y + 1}, column ${p.x + 1}. Arrow keys move it.`}
              onPointerDown={e => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); setDrag({ i, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0 }); }}
              onPointerMove={e => drag?.i === i && setDrag({ ...drag, dx: e.clientX - drag.x0, dy: e.clientY - drag.y0 })}
              onPointerUp={drop} onPointerCancel={() => setDrag(null)} onKeyDown={e => nudge(e, i)}>
              <span className="cloth-num">{roman(i + 1)}</span>
              <span className="cloth-name">{p.name}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="form-section">
        <span className="form-label">The places, in the order you draw them</span>
        <ol className="place-list">
          {places.map((p, i) => (
            <li key={p.key} className="place-row">
              <span className="place-num" aria-hidden="true">{roman(i + 1)}</span>
              <input ref={el => { names.current[p.key] = el; }} className="card-input" maxLength={60} value={p.name}
                aria-label={`Name of place ${i + 1}`} placeholder="Name this place…" onChange={e => edit(i, { name: e.target.value })} />
              <div className="place-tools">
                <button type="button" className="delete-btn" disabled={i === 0} aria-label={`Draw place ${i + 1} earlier`} onClick={() => reorder(i, -1)}>↑</button>
                <button type="button" className="delete-btn" disabled={i === places.length - 1} aria-label={`Draw place ${i + 1} later`} onClick={() => reorder(i, 1)}>↓</button>
                <button type="button" className="delete-btn" disabled={places.length === 1} aria-label={`Take away place ${i + 1}`} onClick={() => setPlaces(ps => ps.filter((_, j) => j !== i))}>✕</button>
              </div>
              <input className="card-input place-ask" value={p.ask}
                aria-label={`Question for place ${i + 1}`} placeholder="What does it ask? (optional)" onChange={e => edit(i, { ask: e.target.value })} />
            </li>
          ))}
        </ol>
        {places.length < COLS * ROWS && <button type="button" className="h-link" onClick={layNext}>Lay another card</button>}
      </div>

      <div className="form-actions">
        <button className="save-btn" disabled={!label.trim()} onClick={save}>Keep this spread</button>
        <button className="cancel-btn" onClick={onCancel}>Cancel</button>
        {spread && <button className="delete-btn" style={{ marginLeft: "auto" }} onClick={onDelete}>Remove spread</button>}
      </div>
    </div>
  );
}
