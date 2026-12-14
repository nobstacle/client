import io from "socket.io-client";
import { getCachedClientCoords } from "../access-restriction";

const socket = (token: string) => {
  const coords = getCachedClientCoords();
  return io(process.env.NEXT_PUBLIC_BACKEND_URL ?? "", {
    withCredentials: true,
    auth: {
      token,
      ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
    },
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 500,
    reconnectionDelayMax: 3000,
    timeout: 15000,
    transports: ['websocket', 'polling'],
  });
};

export default socket;