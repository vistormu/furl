import { StorageClient } from "./storage/index.ts";
import { mountWorkspace } from "./ui/workspace.ts";
import "./styles/workspace.css";

const DATABASE = "furl-v1";

/** `?reset=1` starts from scratch: wipes this origin's localStorage and the local IndexedDB database, then strips the flag from the URL. */
async function resetLocalState() {
  const url = new URL(location.href);
  if (url.searchParams.get("reset") !== "1") return;
  try {
    localStorage.clear();
  } catch {
    /* storage may be unavailable */
  }
  // other tabs close on versionchange; if one still holds the lock, wait for it, but not forever
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(DATABASE);
    const timer = setTimeout(() => reject(new Error("another furl tab is blocking reset; close it and reload")), 5000);
    request.onsuccess = () => (clearTimeout(timer), resolve());
    request.onerror = () => (clearTimeout(timer), reject(request.error));
  });
  if ("serviceWorker" in navigator)
    for (const registration of await navigator.serviceWorker.getRegistrations()) await registration.unregister();
  if ("caches" in globalThis) for (const key of await caches.keys()) await caches.delete(key);
  url.searchParams.delete("reset");
  history.replaceState(null, "", url.pathname + url.search + url.hash);
}

await resetLocalState();
const app = document.getElementById("app")!;
const storage = await new StorageClient(DATABASE).open();
await mountWorkspace(app, storage);
if ("serviceWorker" in navigator)
  void navigator.serviceWorker.register("/sw.js").catch(() => {});
