// MathLive commands that put HTML styles, ids, classes or data on drawn math. A shared notebook, or one opened
// from a link, could use them to cover or imitate Parhelion's page (F042), so wherever math is drawn they are
// redefined to draw only their content. The source keeps them as typed.
export const SAFE_MACROS = {
  htmlStyle: { args: 2, def: '#2' },
  cssId: { args: 2, def: '#2' },
  class: { args: 2, def: '#2' },
  htmlData: { args: 2, def: '#2' },
} as const;
