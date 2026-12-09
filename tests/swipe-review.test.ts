import { expect, it } from 'vitest';
import { canStartReviewSwipe, swipeReview } from '../apps/mobile/src/lib/swipe-review';
it('captures only an intentional horizontal movement', () => {
  expect(canStartReviewSwipe(16, 9)).toBe(true);
  expect(canStartReviewSwipe(-16, 9)).toBe(true);
  expect(canStartReviewSwipe(8, 0)).toBe(false);
  expect(canStartReviewSwipe(100, 100)).toBe(false);
  expect(canStartReviewSwipe(0, 200)).toBe(false);
});
it('uses horizontal distance once the card is held and scales the threshold for wide cards', () => {
  expect(swipeReview(100, 320)).toBe(true);
  expect(swipeReview(-100, 320)).toBe(false);
  expect(swipeReview(30, 320)).toBeNull();
  expect(swipeReview(100, 600)).toBeNull();
  expect(swipeReview(140, 600)).toBe(true);
  expect(swipeReview(-140, 600)).toBe(false);
});
