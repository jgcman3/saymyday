import { beforeEach, expect, it, vi } from 'vitest';
import { aiConsentVersion } from '../packages/contracts';
import { useAiConsent } from '../apps/mobile/src/lib/ai-consent';
import { translate } from '../apps/mobile/src/lib/translation';

const state = vi.hoisted(() => ({
  profile: { ai_consent_version: null as number | null },
  setAiConsent: vi.fn(), alert: vi.fn(),
}));
vi.mock('react-native', () => ({ Alert: { alert: state.alert }, Platform: { OS: 'ios' } }));
vi.mock('../apps/mobile/src/lib/state', () => ({ useApp: () => state }));
vi.mock('../apps/mobile/src/lib/app-language', () => ({ useAppLanguage: () => ({ t: (key: string) => key }) }));

beforeEach(() => {
  vi.resetAllMocks();
  state.profile.ai_consent_version = null;
});

it('never grants on dismissal and lists the recipient and alternatives in all supported languages', async () => {
  const answer = useAiConsent().request();
  const [title, body, buttons, options] = state.alert.mock.calls[0];
  for (const lang of ['ko', 'ja', 'en', 'zh', 'ar'] as const) {
    expect(translate(lang, title)).toContain('OpenAI');
    expect(translate(lang, body)).toContain('OpenAI');
    expect(translate(lang, buttons[0].text)).toBeTruthy();
    expect(translate(lang, buttons[1].text)).toBeTruthy();
  }
  options.onDismiss();
  expect(await answer).toBe(false);
  expect(state.setAiConsent).not.toHaveBeenCalled();
});

it('waits for a confirmed grant, fails closed on write failure and skips the prompt for a current grant', async () => {
  state.alert.mockImplementation((_title, _detail, buttons) => buttons?.[1].onPress());
  state.setAiConsent.mockRejectedValueOnce(new Error('offline'));
  expect(await useAiConsent().request()).toBe(false);
  expect(await useAiConsent().request()).toBe(true);
  expect(state.setAiConsent).toHaveBeenLastCalledWith(true);
  state.alert.mockClear();
  state.profile.ai_consent_version = aiConsentVersion;
  expect(await useAiConsent().request()).toBe(true);
  expect(state.alert).not.toHaveBeenCalled();
  expect(await useAiConsent().revoke()).toBe(true);
  expect(state.setAiConsent).toHaveBeenLastCalledWith(false);
});
