// Where the overlay frame goes. Pure, so it can be tested (docs/REDESIGN.md V5).

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Viewport {
  width: number;
  height: number;
}

export const FULL_WIDTH = 400;
export const FULL_MAX_HEIGHT = 780;
export const FULL_EDGE = 32; // floats clear of the window edge and Dojo's scrollbar
export const FULL_MIN_TOP = 72;
export const FLOAT_GAP = 12; // below the editor's top edge
export const WIDE_WIDTH = 720; // "Expand
export const PILL_WIDTH = 360;
export const PILL_HEIGHT = 64;
export const PILL_INSET = 16;

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

// `editor` = the Monaco box in viewport coordinates, or null when it isn't on the page.
// `wide` = the student expanded the panel: wider, and as tall as the window allows.
export function fullBox(editor: Box | null, vp: Viewport, wide = false): Box {
  const top = wide ? FULL_MIN_TOP : Math.max(FULL_MIN_TOP, (editor?.top ?? 0) + FLOAT_GAP);
  const width = Math.max(0, Math.min(wide ? WIDE_WIDTH : FULL_WIDTH, vp.width - 2 * FULL_EDGE));
  const maxHeight = wide ? vp.height : FULL_MAX_HEIGHT;
  const height = Math.max(240, Math.min(maxHeight, vp.height - top - FULL_EDGE));
  return { left: vp.width - FULL_EDGE - width, top: Math.min(top, Math.max(0, vp.height - height)), width, height };
}

// Bottom-right of the editor, inset 16 px, kept inside the viewport.
export function pillBox(editor: Box | null, vp: Viewport): Box {
  const right = editor ? editor.left + editor.width : vp.width;
  const bottom = editor ? editor.top + editor.height : vp.height;
  const width = Math.min(PILL_WIDTH, vp.width - 16);
  return {
    left: clamp(right - PILL_INSET - width, 8, Math.max(8, vp.width - width - 8)),
    top: clamp(bottom - PILL_INSET - PILL_HEIGHT, 8, Math.max(8, vp.height - PILL_HEIGHT - 8)),
    width,
    height: PILL_HEIGHT,
  };
}
