import { useEffect, useState } from 'react';
import NetInfo from '@react-native-community/netinfo';

export function useOnline(): boolean {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    const sub = NetInfo.addEventListener((state) => {
      setOnline(state.isConnected !== false);
    });
    void NetInfo.fetch().then((state) => {
      setOnline(state.isConnected !== false);
    });
    return () => sub();
  }, []);

  return online;
}
