const MARGIN = 16;

/**
 * Where a sheet's body should scroll so a field is fully visible, or null when
 * it already is. A field taller than the space shows its end, which is where
 * the caret is. `y` is the field's top within the content.
 */
export function revealOffset({ y, height, offset, viewport }) {
  if (!(viewport > 0)) return null;
  const bottom = y + height + MARGIN;
  if (bottom > offset + viewport) return Math.round(bottom - viewport);
  if (y - MARGIN < offset) return offset > 0 ? Math.max(0, Math.round(y - MARGIN)) : null;
  return null;
}
