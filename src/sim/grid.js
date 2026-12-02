/** Fixed spatial hash. clear() each step, then insert. No per-query allocation. */

export function createGrid(arena, cell, maxProxies) {
  const cols = Math.ceil(arena / cell);
  return {
    cols,
    cell,
    head: new Int32Array(cols * cols),
    next: new Int32Array(maxProxies),
    idx: new Int32Array(maxProxies),
    n: 0,
  };
}

export function gridClear(g) {
  g.head.fill(-1);
  g.n = 0;
}

export function gridInsert(g, index, x, y) {
  if (g.n >= g.idx.length) return;
  let c = (x / g.cell) | 0;
  let r = (y / g.cell) | 0;
  if (c < 0) c = 0;
  else if (c >= g.cols) c = g.cols - 1;
  if (r < 0) r = 0;
  else if (r >= g.cols) r = g.cols - 1;
  const cell = r * g.cols + c;
  const p = g.n++;
  g.idx[p] = index;
  g.next[p] = g.head[cell];
  g.head[cell] = p;
}

export function gridVisit(g, x, y, rad, fn) {
  let minC = ((x - rad) / g.cell) | 0;
  let maxC = ((x + rad) / g.cell) | 0;
  let minR = ((y - rad) / g.cell) | 0;
  let maxR = ((y + rad) / g.cell) | 0;
  if (minC < 0) minC = 0;
  if (minR < 0) minR = 0;
  if (maxC >= g.cols) maxC = g.cols - 1;
  if (maxR >= g.cols) maxR = g.cols - 1;
  for (let r = minR; r <= maxR; r++) {
    const row = r * g.cols;
    for (let c = minC; c <= maxC; c++) {
      let p = g.head[row + c];
      while (p !== -1) {
        fn(g.idx[p]);
        p = g.next[p];
      }
    }
  }
}
