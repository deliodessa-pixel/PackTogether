import { NativeTabs } from 'expo-router/unstable-native-tabs';

import { Palette } from '@/constants/theme';

// Icon takes the `sf` (iOS) and `md` (Android) props. `disableAutomaticContentInsets` stays on
// every trigger: the screens' safe-area classes are the one inset mechanism.
export default function AppTabs() {
  return (
    <NativeTabs backgroundColor={Palette.paper} tintColor={Palette.forest}>
      <NativeTabs.Trigger name="index" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="house.fill" md="home" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="packing" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Label>Packing</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="suitcase.fill" md="luggage" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="shopping" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Label>Shopping</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="cart.fill" md="shopping_cart" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="wallet" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Label>Travel Wallet</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="doc.text.fill" md="description" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="family" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Label>Family</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="person.2.fill" md="group" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
