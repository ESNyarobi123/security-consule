import { useEffect, useState } from 'react';
import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';

function connected(state: NetInfoState): boolean {
  // `isInternetReachable` is often false on the iOS simulator even while
  // HTTPS to the API succeeds. The radio state is the reliable signal.
  return state.isConnected !== false;
}

export function useOnline(): boolean {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    const sub = NetInfo.addEventListener((state) => {
      setOnline(connected(state));
    });
    void NetInfo.fetch().then((state) => {
      setOnline(connected(state));
    });
    return () => sub();
  }, []);

  return online;
}
