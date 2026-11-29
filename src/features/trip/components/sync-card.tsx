import { Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Palette } from '@/constants/theme';
import { useTripStore } from '../store/trip-store';
import { joinNames } from '../utils';
import { Avatar } from './chips';
import { Panel } from './panel';

function syncedLabel(lastSync: number | null) {
  if (!lastSync) return 'Not synced yet';
  const s = Math.round((Date.now() - lastSync) / 1000);
  if (s < 45) return 'Synced just now';
  const m = Math.round(s / 60);
  return m < 60 ? `Synced ${m} min ago` : 'Synced a while ago';
}

/** "Shared with Anna & Dima · ✓ Synced just now · In sync" */
export function SyncCard() {
  const data = useTripStore((s) => s.data);
  const lastSync = useTripStore((s) => s.lastSync);
  const syncError = useTripStore((s) => s.syncError);
  if (!data) return null;
  const names = data.members.map((m) => m.name);
  const offline = !!syncError;
  return (
    <Panel className="flex-row items-center gap-3">
      <View className="flex-row">
        {data.members.slice(0, 3).map((m, i) => (
          <View key={m.userId} style={{ marginLeft: i ? -10 : 0 }}>
            <Avatar name={m.name} index={i} size={40} />
          </View>
        ))}
      </View>
      <View className="flex-1 gap-0.5">
        <Text className="font-serif-semi text-[16px] text-foreground" numberOfLines={1}>
          {names.length > 1 ? `Shared with ${joinNames(names)}` : 'Only you so far'}
        </Text>
        <View className="flex-row items-center gap-1">
          <Icon sf={offline ? 'exclamationmark.circle' : 'checkmark'} ion={offline ? 'alert-circle-outline' : 'checkmark'} size={12} color={offline ? Palette.peachInk : Palette.sageInk} />
          <Text className={offline ? 'text-[13px] text-peach-ink' : 'text-[13px] text-sage-ink'}>{offline ? 'Waiting for connection' : syncedLabel(lastSync)}</Text>
        </View>
      </View>
      <View className={offline ? 'flex-row items-center gap-1.5 rounded-full bg-peach px-3 py-1.5' : 'flex-row items-center gap-1.5 rounded-full bg-sage px-3 py-1.5'}>
        <Icon sf={offline ? 'icloud.slash' : 'icloud'} ion={offline ? 'cloud-offline-outline' : 'cloud-outline'} size={14} color={offline ? Palette.peachInk : Palette.sageInk} />
        <Text className={offline ? 'text-[13px] font-medium text-peach-ink' : 'text-[13px] font-medium text-sage-ink'}>{offline ? 'Offline' : 'In sync'}</Text>
      </View>
    </Panel>
  );
}
