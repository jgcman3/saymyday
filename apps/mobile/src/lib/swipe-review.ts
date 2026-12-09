export function swipeReviewDistance(width: number): number {
  return Math.min(140, Math.max(72, width * 0.28));
}

export function canStartReviewSwipe(dx: number, dy: number): boolean {
  const horizontal = Math.abs(dx);
  return horizontal > 10 && horizontal > Math.abs(dy) * 1.2;
}

/** Physical directions stay the same for every UI language. */
export function swipeReview(dx: number, width: number): boolean | null {
  if (Math.abs(dx) < swipeReviewDistance(width)) return null;
  return dx > 0;
}
