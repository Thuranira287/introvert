'use client';

import { useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { tokenStorage } from '../lib/api';

const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:4000';

export function useNotificationsSocket(enabled: boolean) {
  const [socket, setSocket] = useState<Socket | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const token = tokenStorage.getAccessToken();
    if (!token) return;

    const instance = io(`${SOCKET_URL}/notifications`, {
      auth: { token },
      transports: ['websocket'],
    });
    setSocket(instance);

    return () => {
      instance.disconnect();
      setSocket(null);
    };
  }, [enabled]);

  return socket;
}
