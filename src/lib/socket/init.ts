import io from "socket.io-client";
import { getCachedClientCoords } from "../access-restriction";

export function buildSocketAuth(token: string): Record<string, any> {
  const coords = getCachedClientCoords();
  return {
    token,
    ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
  };
}

const socket = (token: string) => {
  return io(process.env.NEXT_PUBLIC_BACKEND_URL ?? "", {
    withCredentials: true,
    auth: buildSocketAuth(token),
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 500,
    reconnectionDelayMax: 3000,
    timeout: 15000,
    transports: ['websocket', 'polling'],
  });
};

export default socket;