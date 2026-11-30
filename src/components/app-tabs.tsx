import { NativeTabs } from 'expo-router/native-tabs';

import { Palette } from '@/constants/theme';
import { usePhotosAwaitingAction } from '@/hooks/use-photos-awaiting';

export default function AppTabs() {
  const { total: awaiting } = usePhotosAwaitingAction();
  return (
    <NativeTabs
      disableTransparentOnScrollEdge
      backgroundColor={Palette.white}
      shadowColor={Palette.line}
      indicatorColor={Palette.goSoft}
      tintColor={Palette.go}
      labelStyle={{
        default: { color: Palette.inkSoft, fontSize: 11 },
        selected: { color: Palette.go, fontSize: 11, fontWeight: '700' },
      }}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Autour</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'location', selected: 'location.fill' }} />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="map">
        <NativeTabs.Trigger.Label>Carte</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'map', selected: 'map.fill' }} />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="photos">
        <NativeTabs.Trigger.Label>Mes photos</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'photo.on.rectangle', selected: 'photo.fill.on.rectangle.fill' }} />
        {/* Rendue seulement s'il y a quelque chose à faire : `hidden` n'est pas respecté sous iOS 18. */}
        {awaiting > 0 ? <NativeTabs.Trigger.Badge>{String(awaiting)}</NativeTabs.Trigger.Badge> : null}
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="collective">
        <NativeTabs.Trigger.Label>Communauté</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'person.2', selected: 'person.2.fill' }} />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
