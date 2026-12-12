import { Platform, StyleSheet, View } from 'react-native';
import { useAppLanguage } from '../lib/app-language';
import { BrandMark } from './launch-screen';
import { Label, Panel, usePalette } from './ui';

export function ReminderPermissionPreview() {
  const c = usePalette();
  const { language, t } = useAppLanguage();
  const android = Platform.OS === 'android';
  if (android && Number(Platform.Version) < 33) return null;

  const rtl = language === 'ar';
  const direction = rtl ? 'row-reverse' : 'row';
  const prompt = t(android ? 'SayMyDay가 알림을 보내도록 허용할까요?' : 'SayMyDay의 알림을 받을까요?');
  const actions = android ? [true, false] : [false, true];
  return <View style={preview.center}>
    <View accessible accessibilityRole="image" accessibilityLabel={`${t('알림 허용 화면 예시')}. ${prompt}`} pointerEvents="none"
      style={[preview.frame, { borderColor: c.border }]}>
      <Panel style={preview.dialog}>
        <View style={[preview.app, { flexDirection: direction }]}>
          <BrandMark size={22} />
          <Label style={preview.appName}>SayMyDay</Label>
        </View>
        <Label style={[preview.question, { textAlign: rtl ? 'right' : 'left' }]}>{prompt}</Label>
        <View style={[preview.actions, { flexDirection: android ? 'column' : direction }]}>
          {actions.map(allow => <View key={String(allow)} style={[preview.action, !android && preview.inlineAction,
            { backgroundColor: allow ? c.accent : c.background, borderColor: allow ? c.accent : c.border }]}>
            <Label style={[preview.actionText, { color: allow ? '#382920' : c.muted }]}>{t(allow ? '허용' : '허용 안 함')}</Label>
          </View>)}
        </View>
      </Panel>
    </View>
    <Label aria-hidden style={[preview.caption, { color: c.muted }]}>{t('알림 허용 화면 예시')}</Label>
  </View>;
}

const preview = StyleSheet.create({
  center: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', gap: 12, paddingVertical: 8 },
  frame: { width: '100%', maxWidth: 320, padding: 7, borderWidth: 1, borderRadius: 27 },
  dialog: { padding: 16, gap: 13, borderRadius: 20 },
  app: { alignItems: 'center', gap: 8 },
  appName: { fontWeight: '700', fontSize: 12, lineHeight: 18 },
  question: { fontWeight: '600', fontSize: 16, lineHeight: 22 },
  actions: { gap: 8 },
  action: { paddingHorizontal: 7, paddingVertical: 7, borderRadius: 11, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  inlineAction: { flex: 1 },
  actionText: { fontWeight: '600', fontSize: 13, lineHeight: 18, textAlign: 'center' },
  caption: { fontSize: 12, lineHeight: 16, textAlign: 'center' },
});
