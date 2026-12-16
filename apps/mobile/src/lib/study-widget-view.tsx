import { HStack, Image, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import { containerBackground, cornerRadius, font, foregroundStyle, frame, lineLimit, minimumScaleFactor, padding, resizable, widgetURL } from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

type StudyWidgetProps = {
  title: string; detail: string; url: string; sentence?: string; logoUri?: string;
  landscape?: (string | undefined)[];
};

function StudyWidget({ title, detail, url, sentence, logoUri, landscape }: StudyWidgetProps, environment: WidgetEnvironment) {
  'widget';
  const small = environment.widgetFamily === 'systemSmall';
  const dark = environment.colorScheme === 'dark';
  const margins = environment.widgetContentMargins;
  const scene = landscape?.[(dark ? 2 : 0) + (small ? 0 : 1)];
  const ink = dark ? '#FFDAC1' : '#7C482F';
  const height = small ? 48 : 62;
  return <ZStack alignment="bottom" modifiers={[
    containerBackground({ type: 'linearGradient', colors: dark ? ['#453127', '#593928'] : ['#FFF1E4', '#FFDFC8'],
      startPoint: { x: 0.3, y: 0 }, endPoint: { x: 0.7, y: 1 } }, 'widget'),
    ...(url ? [widgetURL(url)] : []),
  ]}>
    {scene && <Image uiImage={scene} modifiers={[
      resizable(), frame({ height }), padding({ leading: -(margins?.leading ?? 16),
        trailing: -(margins?.trailing ?? 16), bottom: -(margins?.bottom ?? 16) }),
    ]} />}
    <VStack alignment="leading" spacing={small ? 5 : 7} modifiers={[
      padding({ bottom: scene ? height - (margins?.bottom ?? 16) - 4 : 0 }),
      frame({ maxWidth: 1000, maxHeight: 1000, alignment: scene ? 'topLeading' : 'leading' }),
    ]}>
      <HStack spacing={5}>
        {logoUri && <Image uiImage={logoUri} modifiers={[resizable(), frame({ width: 22, height: 22 }), cornerRadius(5)]} />}
        <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(ink), lineLimit(1), minimumScaleFactor(0.72)]}>{sentence ? title : 'SayMyDay'}</Text>
      </HStack>
      <Text modifiers={[font({ size: sentence && small ? 16 : 20, weight: 'semibold', design: 'rounded' }),
        foregroundStyle(dark ? '#FFF6EE' : '#382920'), lineLimit(small ? 5 : 4), minimumScaleFactor(0.65)]}>{sentence || title}</Text>
      {!sentence && <Text modifiers={[font({ size: 13 }), foregroundStyle(ink)]}>{detail}</Text>}
    </VStack>
  </ZStack>;
}

export default createWidget('StudyWidget', StudyWidget, { title: 'One sentence today', detail: 'Start with something you want to say', url: '' });
