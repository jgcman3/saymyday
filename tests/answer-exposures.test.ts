import { expect, it, vi } from 'vitest';
import { createAnswerExposures } from '../apps/mobile/src/lib/answer-exposures';

it('shows immediately, shares repeated hints, and orders only the matching grade behind the write', async () => {
  let complete!: () => void;
  const write = vi.fn(() => new Promise<void>(resolve => { complete = resolve; }));
  const tracker = createAnswerExposures(write);
  expect(tracker.mark('a')).toBeUndefined();
  tracker.mark('a');
  const grade = vi.fn();
  const finished = tracker.beforeStudy('a').then(grade);
  await tracker.beforeStudy('b');
  expect(grade).not.toHaveBeenCalled();
  complete();
  await finished;
  tracker.mark('a');
  expect(write).toHaveBeenCalledTimes(1);
  expect(grade).toHaveBeenCalledTimes(1);
});

it('retries a failed hint write before grading and never counts it as unassisted', async () => {
  const write = vi.fn<() => Promise<void>>().mockRejectedValueOnce(Error('offline'))
    .mockRejectedValueOnce(Error('offline')).mockResolvedValue(undefined);
  const tracker = createAnswerExposures(write);
  tracker.mark('card');
  await expect(tracker.beforeStudy('card')).rejects.toThrow('exposure_not_saved');
  await tracker.beforeStudy('card');
  expect(write).toHaveBeenCalledTimes(3);
});
