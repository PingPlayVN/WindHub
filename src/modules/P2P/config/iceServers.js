const env = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : {};

const DEFAULT_STUN_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

const turnServers = [];
if (env.VITE_P2P_TURN_URL) {
  const turnEntry = { urls: env.VITE_P2P_TURN_URL };
  if (env.VITE_P2P_TURN_USER) turnEntry.username = env.VITE_P2P_TURN_USER;
  if (env.VITE_P2P_TURN_CREDENTIAL) turnEntry.credential = env.VITE_P2P_TURN_CREDENTIAL;
  turnServers.push(turnEntry);
}

export const ICE_SERVERS = [...DEFAULT_STUN_SERVERS, ...turnServers];
