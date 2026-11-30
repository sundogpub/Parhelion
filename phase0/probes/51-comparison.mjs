// F032 / D022: a comparison (bold =) displays true/false.
import { replay } from '../replay.mjs';
const B = '\\mathrel{\\bm{=}}';
const src = ['x\\coloneq1', 'y\\coloneq1', `x${B}y`, `x${B}2`, 'L\\coloneq3\\cdot meter', `L${B}300\\cdot centimeter`, `L${B}3\\cdot second`, `z${B}1`];
for (const c of replay({ cells: src.map((source, i) => ({ id: 'c' + i, source })) }, { mathcad: true }))
  console.log(c.source.padEnd(40), c.kind.padEnd(10), (c.displayLatex ?? '').padEnd(56), JSON.stringify(c.diagnostics));
