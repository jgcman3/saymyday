import { expect, it } from 'vitest';
import { swipeReview } from '../apps/mobile/src/lib/swipe-review';
it('requires a deliberate horizontal swipe in either direction', () => {
  expect(swipeReview(100, 10, 320)).toBe(true);
  expect(swipeReview(-100, 10, 320)).toBe(false);
  expect(swipeReview(30, 0, 320)).toBeNull();
  expect(swipeReview(100, 100, 320)).toBeNull();
  expect(swipeReview(0, 200, 320)).toBeNull();
});
it('scales the distance for wide cards and accepts the exact threshold', () => {
  expect(swipeReview(100, 0, 600)).toBeNull();
  expect(swipeReview(140, 0, 600)).toBe(true);
  expect(swipeReview(-140, 0, 600)).toBe(false);
});
