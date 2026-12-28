// Colour themes (spec §6.1). A theme changes the page, the board and the colour
// placed blocks settle into. The pieces keep their own colours in every theme,
// so colour still means "in play". Page colours are CSS, keyed on <html data-theme>.

export interface CanvasTheme {
  frameTop: string;
  frameBottom: string;
  frameShadow: string;
  wellTop: string;
  wellBottom: string;
  wellEdge: string;
  /** Empty cells, in the two alternating 3 × 3 box shades. */
  cell: string;
  cellAlt: string;
  /** "r, g, b" of the shadow inside an empty cell, and how strong it is. */
  cellShade: string;
  cellShadeAlpha: number;
  /** Light catching the bottom edge of an empty cell. */
  cellLight: number;
  /** The colour every placed block settles into. */
  board: string;
  /** Pieces that can't fit, and the board at game over. */
  grey: string;
  blockShadow: string;
  liftShadow: string;
  shelfTop: string;
  shelfBottom: string;
  shelfEdge: string;
  shelfShadow: string;
}

export interface Theme {
  id: string;
  name: string;
  /** The page colour, for the browser bar. */
  page: string;
  canvas: CanvasTheme;
}

export const THEMES: Theme[] = [
  {
    id: 'lavender', name: 'Lavender', page: '#f3efff',
    canvas: {
      frameTop: '#ffffff', frameBottom: '#e9ecf8', frameShadow: 'rgba(60, 55, 130, 0.22)',
      wellTop: '#bfc7e2', wellBottom: '#d3d9ee', wellEdge: 'rgba(255, 255, 255, 0.9)',
      cell: '#eef1fb', cellAlt: '#cdd4f0', cellShade: '55, 65, 120', cellShadeAlpha: 1, cellLight: 0.7,
      board: '#7e8cc8', grey: '#a9afbf',
      blockShadow: 'rgba(40, 32, 90, 0.32)', liftShadow: 'rgba(40, 32, 90, 0.3)',
      shelfTop: 'rgba(255, 255, 255, 0.7)', shelfBottom: 'rgba(255, 255, 255, 0.35)',
      shelfEdge: 'rgba(255, 255, 255, 0.9)', shelfShadow: 'rgba(60, 55, 130, 0.12)',
    },
  },
  {
    id: 'mint', name: 'Mint', page: '#e9f6ef',
    canvas: {
      frameTop: '#ffffff', frameBottom: '#e5f2eb', frameShadow: 'rgba(30, 90, 70, 0.2)',
      wellTop: '#b5d6c7', wellBottom: '#cbe4d8', wellEdge: 'rgba(255, 255, 255, 0.9)',
      cell: '#eef8f3', cellAlt: '#cce6da', cellShade: '35, 95, 75', cellShadeAlpha: 1, cellLight: 0.7,
      board: '#6c9d8e', grey: '#a8b5b0',
      blockShadow: 'rgba(20, 70, 55, 0.32)', liftShadow: 'rgba(20, 70, 55, 0.3)',
      shelfTop: 'rgba(255, 255, 255, 0.7)', shelfBottom: 'rgba(255, 255, 255, 0.35)',
      shelfEdge: 'rgba(255, 255, 255, 0.9)', shelfShadow: 'rgba(30, 90, 70, 0.12)',
    },
  },
  {
    id: 'sand', name: 'Sand', page: '#fbf1e4',
    canvas: {
      frameTop: '#ffffff', frameBottom: '#f5ece0', frameShadow: 'rgba(120, 80, 40, 0.2)',
      wellTop: '#dfcbb2', wellBottom: '#ebdcc8', wellEdge: 'rgba(255, 255, 255, 0.9)',
      cell: '#fcf6ee', cellAlt: '#f0e1cc', cellShade: '120, 85, 45', cellShadeAlpha: 1, cellLight: 0.7,
      board: '#b0927a', grey: '#bbb2a8',
      blockShadow: 'rgba(90, 55, 25, 0.3)', liftShadow: 'rgba(90, 55, 25, 0.28)',
      shelfTop: 'rgba(255, 255, 255, 0.7)', shelfBottom: 'rgba(255, 255, 255, 0.35)',
      shelfEdge: 'rgba(255, 255, 255, 0.9)', shelfShadow: 'rgba(120, 80, 40, 0.12)',
    },
  },
  {
    id: 'night', name: 'Night', page: '#181a2e',
    canvas: {
      frameTop: '#2f3258', frameBottom: '#262947', frameShadow: 'rgba(0, 0, 0, 0.45)',
      wellTop: '#14152a', wellBottom: '#1b1d36', wellEdge: 'rgba(255, 255, 255, 0.1)',
      cell: '#252846', cellAlt: '#30345a', cellShade: '0, 0, 0', cellShadeAlpha: 1.8, cellLight: 0.07,
      board: '#5f6aa3', grey: '#565a74',
      blockShadow: 'rgba(0, 0, 0, 0.5)', liftShadow: 'rgba(0, 0, 0, 0.55)',
      shelfTop: 'rgba(255, 255, 255, 0.08)', shelfBottom: 'rgba(255, 255, 255, 0.03)',
      shelfEdge: 'rgba(255, 255, 255, 0.12)', shelfShadow: 'rgba(0, 0, 0, 0.3)',
    },
  },
];

export const THEME_IDS = THEMES.map((t) => t.id);
export const DEFAULT_THEME = 'lavender';

export const themeById = (id: string): Theme => THEMES.find((t) => t.id === id) ?? THEMES[0]!;

let current: CanvasTheme = THEMES[0]!.canvas;
/** The colours the canvas draws with now. */
export const colors = (): CanvasTheme => current;

/** Switch the canvas colours. The caller clears the sprite cache and redraws. */
export function useTheme(id: string): Theme {
  const t = themeById(id);
  current = t.canvas;
  return t;
}
