import { Text, VStack } from '@expo/ui/swift-ui';
import { containerBackground, font, foregroundStyle, lineLimit, minimumScaleFactor, widgetURL } from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

type StudyWidgetProps = { title: string; detail: string; url: string; sentence?: string };

function StudyWidget({ title, detail, url, sentence }: StudyWidgetProps, environment: WidgetEnvironment) {
  'widget';
  const small = environment.widgetFamily === 'systemSmall';
  return <VStack alignment="leading" spacing={7}
    modifiers={[containerBackground('#F2AD8D', 'widget'), ...(url ? [widgetURL(url)] : [])]}>
    <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle('#513529'), lineLimit(1)]}>{sentence ? title : 'SayMyDay'}</Text>
    <Text modifiers={[font({ size: sentence && small ? 16 : 20, weight: 'semibold', design: 'rounded' }), foregroundStyle('#382920'),
      lineLimit(small ? 5 : 4), minimumScaleFactor(0.75)]}>{sentence || title}</Text>
    {!sentence && <Text modifiers={[font({ size: 13 }), foregroundStyle('#513529')]}>{detail}</Text>}
  </VStack>;
}

export default createWidget('StudyWidget', StudyWidget, { title: 'One sentence today', detail: 'Start with something you want to say', url: '' });
