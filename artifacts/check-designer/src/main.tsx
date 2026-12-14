import { createRoot } from "react-dom/client";
import App from "./App";
import { replaceCatalog } from "./lib/templateRegistry";
import { initializeOrders } from "./lib/orderClient";
import { createDesktopServices } from "./platform/electronServices";
import { createBrowserServices } from "./platform/browserServices";
import { configureServices } from "./platform/services";
import "./index.css";

const root = createRoot(document.getElementById("root")!);
async function start() {
  try {
    const services = createDesktopServices(window) ?? createBrowserServices(message => window.confirm(message));
    configureServices(services);
    if (services.catalog) replaceCatalog(await services.catalog.read());
    await initializeOrders();
    root.render(<App />);
  } catch {
    root.render(<main className="workspace-page" role="alert">GANYA could not open its local data. Sign in to the Windows profile that saved the data and restart GANYA.</main>);
  }
}
void start();
