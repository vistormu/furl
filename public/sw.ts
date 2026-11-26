// minimal service worker; T3 owns the real offline behavior
declare const self: {addEventListener(type: string, listener: () => void): void; skipWaiting(): Promise<void>; clients: {claim(): Promise<void>}};
self.addEventListener('install', () => void self.skipWaiting());
self.addEventListener('activate', () => void self.clients.claim());
