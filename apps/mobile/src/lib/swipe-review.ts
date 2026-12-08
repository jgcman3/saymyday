/** Physical directions stay the same for every UI language. */
export function swipeReview(dx: number, dy: number, width: number): boolean | null {
  const threshold = Math.min(140, Math.max(72, width * 0.28));
  if (Math.abs(dx) < threshold || Math.abs(dx) <= Math.abs(dy) * 1.5) return null;
  return dx > 0;
}
