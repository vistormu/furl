import { StorageClient } from "./storage/index.ts";
import { mountWorkspace } from "./ui/workspace.ts";
import "./styles/workspace.css";
const app = document.getElementById("app")!;
const storage = await new StorageClient("furl-v1").open();
await mountWorkspace(app, storage);
if ("serviceWorker" in navigator)
  void navigator.serviceWorker.register("/sw.js").catch(() => {});
