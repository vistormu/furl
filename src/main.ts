import { StorageClient } from "./storage/index.ts";
import { mountApp } from "./ui/app.ts";
import "@fontsource/arimo/latin-400.css";
import "@fontsource/arimo/latin-700.css";
import "@fontsource/arimo/latin-ext-400.css";
import "@fontsource/arimo/latin-ext-700.css";
import "@fontsource/arimo/greek-400.css";
import "@fontsource/arimo/greek-700.css";
import "@fontsource/cousine/latin-400.css";
import "@fontsource/cousine/latin-700.css";
import "@fontsource/cousine/latin-ext-400.css";
import "@fontsource/cousine/latin-ext-700.css";
import "@fontsource/cousine/greek-400.css";
import "@fontsource/cousine/greek-700.css";
import "@fontsource/gelasio/latin-400.css";
import "@fontsource/gelasio/latin-700.css";
import "@fontsource/gelasio/latin-400-italic.css";
import "@fontsource/gelasio/latin-700-italic.css";
import "@fontsource/gelasio/latin-ext-400.css";
import "@fontsource/gelasio/latin-ext-700.css";
import "@fontsource/gelasio/latin-ext-400-italic.css";
import "@fontsource/gelasio/latin-ext-700-italic.css";
import "./styles/workspace.css";
import "./styles/pages.css";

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
  // saved workspaces are gone, so no workspace route can still be valid: start at home
  history.replaceState(null, "", "/");
}

await resetLocalState();
try {
  void navigator.storage?.persist?.().catch(() => {});
} catch {
  // Storage access can be disabled by the browser.
}
const app = document.getElementById("app")!;
const storage = await new StorageClient(DATABASE).open();
await mountApp(app, storage);
if ("serviceWorker" in navigator)
  void navigator.serviceWorker.register("/sw.js").catch(() => {});
