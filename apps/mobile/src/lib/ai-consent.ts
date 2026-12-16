import { Alert, Platform } from 'react-native';
import { aiConsentVersion } from '../../../../packages/contracts';
import { useAppLanguage } from './app-language';
import { useApp } from './state';

const title = 'OpenAI에 음성과 문장을 보내도 될까요?';
const disclosure = '음성 인식, 번역, 말하기 평가와 정답 듣기에 필요한 녹음, 원문, 번역문, 받아쓴 답변과 언어 정보를 OpenAI에 보냅니다. 개인정보는 말하거나 입력하지 마세요.\n\n거절해도 오늘의 표현을 저장하고 카드로 복습할 수 있어요. 마이 → 계정 관리에서 언제든 철회할 수 있어요.';

function confirmChoice(heading: string, message: string, allow: string, cancel: string) {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(heading + '\n\n' + message));
  return new Promise<boolean>(resolve => Alert.alert(heading, message, [
    { text: cancel, style: 'cancel', onPress: () => resolve(false) },
    { text: allow, onPress: () => resolve(true) },
  ], { cancelable: true, onDismiss: () => resolve(false) }));
}

export function useAiConsent() {
  const { profile, setAiConsent } = useApp();
  const { t } = useAppLanguage();
  const allowed = profile?.ai_consent_version === aiConsentVersion;
  async function change(allow: boolean) {
    const accepted = allow
      ? await confirmChoice(t(title), t(disclosure), t('동의하고 계속하기'), t('동의하지 않기'))
      : await confirmChoice(t('OpenAI 전송 동의를 철회할까요?'), t('새로운 음성 인식, 번역, 말하기 평가와 정답 듣기가 중단돼요. 저장한 카드는 계속 복습할 수 있어요.'), t('동의 철회'), t('취소'));
    if (!accepted) return false;
    try {
      await setAiConsent(allow);
      return true;
    } catch {
      const message = t('연결을 확인한 후 다시 시도해 주세요.');
      if (Platform.OS === 'web') window.alert(message);
      else Alert.alert(message);
      return false;
    }
  }
  return { allowed, request: () => allowed || change(true), revoke: () => change(false) };
}
