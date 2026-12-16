import { useId } from 'react';
import { StyleSheet, useColorScheme, View } from 'react-native';
import Svg, { Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { usePalette } from './ui';

const sunset = {
  sun: '#FFBD8A', far: '#F8C7A6', mid: '#ECAA83', near: '#DC916B',
  ink: '#97593E', light: '#FFF1DC', bird: '#9D543A',
};
const dusk = {
  sun: '#DE9C71', far: '#885437', mid: '#73442F', near: '#4B2E25',
  ink: '#39231E', light: '#BE825D', bird: '#F7BC97',
};
type SceneProps = { colors: typeof sunset; ratio: number };

function Valley({ colors: p, ratio }: SceneProps) {
  return <>
    <Ellipse cx={258} cy={61} rx={33 * ratio} ry={33} fill={p.sun} />
    <Path d="M0 56Q50 31 145 79T350 51V132H0Z" fill={p.far} />
    <Path d="M0 105Q65 85 140 91T270 72T350 62V132H0Z" fill={p.mid} />
    <Path d="M0 89Q90 80 182 108T350 94V132H0Z" fill={p.near} />
    <Path d="M213 89Q268 95 196 104T173 132H243Q166 118 219 110T213 89" fill={p.light} />
    <Path d="M184 36q6-3 10 3q2-7 8-7M164 47q4-2 7 2q1-4 6-4" fill="none" stroke={p.bird} strokeWidth={1.8} strokeLinecap="round" />
    <G fill={p.ink}>
      <Rect x={292} y={37} width={15} height={41} rx={8} />
      <Rect x={313} y={50} width={10} height={29} rx={5} />
      <Path d="M298 70h3v21h-3zM317 70h2v16h-2z" />
    </G>
  </>;
}

function Sailboat({ colors: p, ratio }: SceneProps) {
  return <>
    <Ellipse cx={91} cy={58} rx={32 * ratio} ry={32} fill={p.sun} />
    <Path d="M0 43Q32 45 63 59T148 68Q197 50 234 63Q269 72 301 56T350 40V79H0Z" fill={p.far} />
    <Path d="M0 63Q60 74 170 69T350 67V132H0Z" fill={p.mid} />
    <Path d="M0 95Q50 83 125 99T267 103T350 90V132H0Z" fill={p.near} />
    <Path d="M171 79h35m-23 7h34m-44 9h24m-11 9h26m-47 12h33m-19 10h45" stroke={p.light} strokeWidth={2} strokeLinecap="round" opacity={0.75} />
    <Path d="M174 65L199 27V65ZM203 37Q218 50 220 65H203Z" fill={p.light} />
    <Path d="M169 68H225L217 75H177Z" fill={p.ink} />
    <Path d="M199 25V68M258 34q6-4 11 2q2-7 9-8m-1 18q5-3 8 2q2-5 6-6" stroke={p.bird} strokeWidth={1.7} strokeLinecap="round" fill="none" />
  </>;
}

function Peaks({ colors: p, ratio }: SceneProps) {
  return <>
    <Ellipse cx={242} cy={49} rx={26 * ratio} ry={26} fill={p.sun} />
    <Path d="M0 64L59 32Q64 29 69 32L107 51L144 28Q150 23 156 28L231 72L288 47Q294 44 300 48L350 73V132H0Z" fill={p.far} />
    <Path d="M0 95L82 57L116 68L174 21Q179 16 184 21L252 78L307 62L350 71V132H0Z" fill={p.mid} />
    <Path d="M147 43L174 21Q179 16 184 21L210 43L188 37L179 46L169 36Z" fill={p.light} />
    <Path d="M0 71Q80 74 166 104Q243 77 350 80V132H0Z" fill={p.near} />
    <G fill={p.ink}>
      <Path d="M37 87L55 55H48L61 31L74 55H67L85 87ZM76 89L89 65H84L94 46L104 65H99L112 89Z" />
      <Path d="M0 112Q85 98 184 121Q245 107 350 115V132H0Z" opacity={0.38} />
    </G>
  </>;
}

function Lighthouse({ colors: p, ratio }: SceneProps) {
  return <>
    <Ellipse cx={138} cy={64} rx={31 * ratio} ry={31} fill={p.sun} />
    <Path d="M0 60Q43 40 115 72L350 70V132H0Z" fill={p.far} />
    <Path d="M0 74H350V132H0Z" fill={p.mid} />
    <Path d="M261 70L265 31H279L283 70Z" fill={p.light} />
    <Path d="M263 42H280L281 50H262ZM264 30V21H280V30ZM259 21L272 12L285 21ZM260 30H284V33H260Z" fill={p.ink} />
    <Path d="M268 23H276V29H268Z" fill={p.sun} />
    <Path d="M350 47Q333 46 315 55Q292 66 269 65T225 82L199 89H350Z" fill={p.near} />
    <Path d="M350 70Q301 63 261 86T181 113L135 132H350Z" fill={p.ink} opacity={0.58} />
    <Path d="M121 79H155M147 86H178M157 95H191M165 104H179M134 119H161" fill="none" stroke={p.light} strokeWidth={2} strokeLinecap="round" />
    <Path d="M46 34q7-4 12 3q3-8 10-8m8 13q4-2 8 2q1-5 7-6" stroke={p.bird} strokeWidth={1.7} strokeLinecap="round" fill="none" />
  </>;
}

const scenes = [Valley, Sailboat, Peaks, Lighthouse];

// A padding-free layer gives both SVGs the full card bounds on native and web.
export function DayLandscape({ width, index, showScene = true }: { width: number; index: number; showScene?: boolean }) {
  const { home: { deck } } = usePalette();
  const colors = useColorScheme() === 'dark' ? dusk : sunset;
  const sky = useId().replace(/[^a-zA-Z0-9]/g, '');
  const Scene = scenes[index % scenes.length];
  return <View pointerEvents="none" aria-hidden style={StyleSheet.absoluteFill}>
    <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id={sky} x1="30%" y1="0%" x2="70%" y2="100%">
          <Stop offset={0} stopColor={deck.top} />
          <Stop offset={1} stopColor={deck.bottom} />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${sky})`} />
    </Svg>
    {showScene && <Svg viewBox="0 0 350 132" width="100%" height={132}
      preserveAspectRatio="none" style={{ position: 'absolute', bottom: 0, left: 0 }}>
      <Scene colors={colors} ratio={350 / (width || 350)} />
    </Svg>}
  </View>;
}
