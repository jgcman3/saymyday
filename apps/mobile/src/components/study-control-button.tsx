import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Platform, Pressable, StyleSheet, View, type PressableProps } from 'react-native';
import { useFocusEffect } from 'expo-router';
import Svg, { Circle } from 'react-native-svg';
import { useReducedMotion } from '../lib/reduced-motion';
import { Icon, type IconName } from './icon';
import { Label, usePalette } from './ui';

const recordingTone = { face: '#B65332', pressed: '#9C4124', ink: '#FFFFFF', fill: 'rgba(111,47,24,0.22)' } as const;
const circularRecordingTone = { face: '#C94333', pressed: '#AE3527', ink: '#FFFFFF' } as const;
const speakRadius = 19;
const micDiameter = 88;
const micRadius = micDiameter / 2;
const ringGeometry = { cx: micRadius, cy: micRadius, r: micRadius - 3, strokeWidth: 3.5, fill: 'none' } as const;
const ringLength = 2 * Math.PI * ringGeometry.r;
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const waveformBars = [
  { height: 5, scales: [0.8, 1.18, 0.82, 0.72, 0.8] },
  { height: 9, scales: [0.72, 0.92, 1.18, 0.87, 0.72] },
  { height: 14, scales: [0.9, 0.73, 0.9, 1.12, 0.9] },
  { height: 9, scales: [1.14, 0.86, 0.73, 0.9, 1.14] },
  { height: 5, scales: [0.87, 0.72, 0.9, 1.18, 0.87] },
];
const waveformBeats = [0, 0.25, 0.5, 0.75, 1];

function MovingWaveform({ color }: { color: string }) {
  const reduceMotion = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(0));
  const bars = useMemo(() => waveformBars.map(({ height, scales }) => ({
    height, scaleY: progress.interpolate({ inputRange: waveformBeats, outputRange: scales }),
  })), [progress]);

  useFocusEffect(useCallback(() => {
    if (reduceMotion) return;
    const animation = Animated.loop(Animated.timing(progress, {
      toValue: 1, duration: 1500, easing: Easing.linear, isInteraction: false,
      useNativeDriver: Platform.OS !== 'web',
    }));
    animation.start();
    return () => { animation.stop(); progress.setValue(0); };
  }, [progress, reduceMotion]));

  return <View aria-hidden style={styles.waveform}>
    {bars.map(({ height, scaleY }, index) => <Animated.View key={index} style={[styles.waveformBar, {
      height: height * 1.35, backgroundColor: color, transform: [{ scaleY: reduceMotion ? 1 : scaleY }],
    }]} />)}
  </View>;
}

function RecordingProgress({ durationMs, circular = false }: { durationMs: number; circular?: boolean }) {
  const initialProgress = circular ? 0.07 : 0.04;
  const [progress] = useState(() => new Animated.Value(initialProgress));
  const ringOffset = useMemo(() => circular
    ? progress.interpolate({ inputRange: [0, 1], outputRange: [ringLength, 0] })
    : undefined, [circular, progress]);
  useEffect(() => {
    progress.setValue(initialProgress);
    const animation = Animated.timing(progress, {
      toValue: 1, duration: durationMs, easing: Easing.linear, isInteraction: false,
      useNativeDriver: !circular && Platform.OS !== 'web',
    });
    animation.start();
    return () => animation.stop();
  }, [circular, durationMs, initialProgress, progress]);

  if (circular) return <Svg aria-hidden pointerEvents="none" width={micDiameter} height={micDiameter}
    viewBox={`0 0 ${micDiameter} ${micDiameter}`} style={StyleSheet.absoluteFill}>
    <Circle {...ringGeometry} stroke="rgba(255,255,255,0.28)" />
    <AnimatedCircle {...ringGeometry} stroke={circularRecordingTone.ink} strokeLinecap="round"
      strokeDasharray={ringLength} strokeDashoffset={ringOffset} transform={`rotate(-90 ${micRadius} ${micRadius})`} />
  </Svg>;

  return <Animated.View aria-hidden pointerEvents="none" style={[StyleSheet.absoluteFill, styles.recordingFill, {
    transform: [{ scaleX: progress }],
  }]} />;
}

type StudyControlButtonProps = Pick<PressableProps, 'onPress' | 'accessibilityHint'> & {
  accessibilityLabel: string;
  disabled?: boolean;
  locked?: boolean;
} & (
  { tone: 'mic'; recordingDurationMs?: number; compact?: boolean; circular?: boolean; processing?: boolean }
  | { tone: 'failure' | 'success'; icon: IconName; progress: Animated.AnimatedInterpolation<number> }
);

export function StudyControlButton(props: StudyControlButtonProps) {
  const { accessibilityHint, accessibilityLabel, onPress, disabled = false, locked = false } = props;
  const { accent, reviewButton } = usePalette();
  const speaking = props.tone === 'mic';
  const recordingDurationMs = speaking ? props.recordingDurationMs : undefined;
  const recording = recordingDurationMs !== undefined;
  const compact = speaking && props.compact;
  const circular = speaking && props.circular;
  const processing = speaking && props.processing;
  const colors = speaking
    ? recording
      ? (circular ? circularRecordingTone : recordingTone)
      : { face: accent, pressed: '#E49672', ink: '#442618' }
    : { face: reviewButton[props.tone].face, pressed: reviewButton.pressed, ink: reviewButton[props.tone].ink };
  const surface = speaking ? circular ? styles.micCircle : styles.speakSurface : styles.circleSurface;
  const blocked = disabled || locked;

  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityHint={accessibilityHint}
    accessibilityState={{ disabled: blocked, busy: processing || undefined }} disabled={blocked} onPress={onPress}
    style={[surface, { opacity: disabled && !speaking ? 0.46 : 1 }]}>
    {({ pressed }) => <View pointerEvents="none" style={[surface, styles.face, { backgroundColor: pressed ? colors.pressed : colors.face }]}>
      {speaking ? <>
        {recording && <RecordingProgress durationMs={recordingDurationMs} circular={circular} />}
        {processing ? <ActivityIndicator aria-hidden size="small" color={colors.ink} />
          : circular ? (recording
            ? <View aria-hidden style={[styles.stopIcon, { backgroundColor: colors.ink }]} />
            : <Icon name="mic" color={colors.ink} size={28} />)
            : <View style={[styles.speakContent, compact && styles.compactSpeakContent]}>
              <MovingWaveform color={colors.ink} />
              <Label style={[styles.speakLabel, compact && styles.compactSpeakLabel, { color: colors.ink }]}>{accessibilityLabel}</Label>
            </View>}
      </> : <>
        <Animated.View aria-hidden pointerEvents="none" style={[StyleSheet.absoluteFill, styles.reviewFill, {
          backgroundColor: reviewButton[props.tone].fill, transform: [{ scaleY: props.progress }],
        }]} />
        <View style={styles.reviewIcon}><Icon name={props.icon} color={colors.ink} size={23} /></View>
      </>}
    </View>}
  </Pressable>;
}

const styles = StyleSheet.create({
  face: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  speakSurface: { width: '100%', minHeight: 56, borderRadius: speakRadius },
  micCircle: { width: micDiameter, height: micDiameter, borderRadius: micRadius },
  circleSurface: { width: 56, height: 56, borderRadius: 28 },
  reviewFill: { transformOrigin: 'center bottom' },
  reviewIcon: { zIndex: 1 },
  recordingFill: { backgroundColor: recordingTone.fill, transformOrigin: 'left center' },
  speakContent: { zIndex: 1, width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12, paddingHorizontal: 16 },
  speakLabel: { flexShrink: 1, minWidth: 0, fontSize: 15, lineHeight: 20, fontWeight: '700', textAlign: 'center' },
  compactSpeakContent: { gap: 5, paddingVertical: 9, paddingHorizontal: 8 },
  compactSpeakLabel: { fontSize: 16, lineHeight: 20 },
  stopIcon: { width: 20, height: 20, borderRadius: 4 },
  waveform: { width: 21, height: 22, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 1.5 },
  waveformBar: { width: 2, borderRadius: 1 },
});
