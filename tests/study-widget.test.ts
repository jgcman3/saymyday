import { expect, it, vi } from 'vitest';
import { updateStudyWidget } from '../apps/mobile/src/lib/study-widget';

const widget = vi.hoisted(() => ({ updateTimeline: vi.fn(), updateSnapshot: vi.fn() }));
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
vi.mock('expo', () => ({ requireOptionalNativeModule: () => ({}) }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: { scheme: 'saymyday-dev' } } } }));
vi.mock('expo-asset', () => ({ Asset: {} }));
vi.mock('expo-file-system', () => ({ File: class {} }));
vi.mock('expo-widgets', () => ({ widgetsDirectory: null }));
vi.mock('../apps/mobile/src/lib/study-widget-view', () => ({ default: widget }));

it('publishes only the latest home card and clears pending private content on sign-out', async () => {
  const today = new Date().toISOString().slice(0, 10);
  const publish = (sentence: string) => updateStudyWidget(3, 'ko', { sentence, today, timezone: 'UTC' });
  await Promise.all([publish('첫 문장'), publish('지금 문장')]);
  expect(widget.updateTimeline).toHaveBeenCalledTimes(1);
  const [current, tomorrow] = widget.updateTimeline.mock.calls[0][0];
  expect(current.props).toMatchObject({ title: '오늘의 문장', sentence: '지금 문장', url: 'saymyday-dev://home' });
  expect(tomorrow.props).not.toHaveProperty('sentence');
  await Promise.all([publish('이전 문장'), updateStudyWidget(0, 'ko')]);
  expect(widget.updateTimeline).toHaveBeenCalledTimes(1);
  expect(widget.updateSnapshot).toHaveBeenCalledTimes(1);
  expect(widget.updateSnapshot.mock.calls[0][0]).not.toHaveProperty('sentence');
});

it('keeps landscape images out of the next day and app-only fallback', async () => {
  const today = new Date().toISOString().slice(0, 10);
  await updateStudyWidget(1, 'ko', { sentence: '안녕', sceneIndex: 5, today, timezone: 'UTC' });
  const [current, next] = widget.updateTimeline.mock.calls.at(-1)![0];
  expect(current.props.landscape).toHaveLength(4);
  expect(next.props).not.toHaveProperty('landscape');
  await updateStudyWidget(0, 'ko');
  expect(widget.updateSnapshot.mock.calls.at(-1)![0]).not.toHaveProperty('landscape');
});
