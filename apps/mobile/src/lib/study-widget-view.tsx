import { Text, VStack } from '@expo/ui/swift-ui';
import { containerBackground, font, foregroundStyle, widgetURL } from '@expo/ui/swift-ui/modifiers';
import { createWidget } from 'expo-widgets';

type StudyWidgetProps = { title: string; detail: string; url: string };

function StudyWidget({ title, detail, url }: StudyWidgetProps) {
  'widget';
  return <VStack alignment="leading" spacing={7}
    modifiers={[containerBackground('#F1D8C8', 'widget'), ...(url ? [widgetURL(url)] : [])]}>
    <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle('#634E43')]}>SayMyDay</Text>
    <Text modifiers={[font({ size: 20, weight: 'bold' }), foregroundStyle('#382920')]}>{title}</Text>
    <Text modifiers={[font({ size: 13 }), foregroundStyle('#634E43')]}>{detail}</Text>
  </VStack>;
}

export default createWidget('StudyWidget', StudyWidget, { title: 'One sentence today', detail: 'Start with something you want to say', url: '' });
