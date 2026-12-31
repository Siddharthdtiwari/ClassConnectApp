import { useEffect } from 'react';
import { Linking } from 'react-native';
import Constants from 'expo-constants';
import client from '../api/client';
import { toast } from '../utils/toast';

const parts = (v: string) => String(v || '0').split('.').map((n) => parseInt(n, 10) || 0);
const older = (a: string, b: string) => { const x = parts(a), y = parts(b); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0); } return false; };

// Once per start: asks the server if a newer app exists and offers the download. Silent when offline or up to date.
export default function UpdateNotice() {
  useEffect(() => {
    const t = setTimeout(async () => {
      try {
        const mine = Constants.expoConfig?.version || '1.0.0';
        const { data } = await client.get('/app-version');
        if (data?.url && older(mine, data.latest)) {
          toast.show({ kind: 'info', title: `Update ${data.latest} is ready`, message: data.notes || 'Tap Update to get the newest version.', duration: 12000, action: { label: 'Update', onPress: () => Linking.openURL(data.url).catch(() => {}) } });
        }
      } catch { /* offline or server asleep: try next start */ }
    }, 6000);
    return () => clearTimeout(t);
  }, []);
  return null;
}
