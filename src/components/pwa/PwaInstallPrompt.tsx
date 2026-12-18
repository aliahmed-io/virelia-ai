"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Download } from "lucide-react";

interface InstallEvent extends Event {
  prompt(): Promise<unknown>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const InstallContext = createContext({ installed: false, install: null as (() => Promise<void>) | null });

export function PwaInstallProvider({ children }: { children: ReactNode }) {
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const displayMode = window.matchMedia("(display-mode: standalone)");
    const update = () => setInstalled(
      displayMode.matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true,
    );
    const capture = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as InstallEvent);
    };
    const complete = () => {
      setInstalled(true);
      setInstallEvent(null);
    };
    update();
    displayMode.addEventListener("change", update);
    window.addEventListener("beforeinstallprompt", capture);
    window.addEventListener("appinstalled", complete);
    return () => {
      displayMode.removeEventListener("change", update);
      window.removeEventListener("beforeinstallprompt", capture);
      window.removeEventListener("appinstalled", complete);
    };
  }, []);

  async function install() {
    if (!installEvent) return;
    setInstallEvent(null);
    try {
      await installEvent.prompt();
      const result = await installEvent.userChoice;
      if (result.outcome === "accepted") setInstalled(true);
    } catch {
      // The browser menu remains available if the install prompt expires.
    }
  }

  return (
    <InstallContext.Provider value={{ installed, install: installEvent ? install : null }}>
      {children}
    </InstallContext.Provider>
  );
}

export function PwaInstallPrompt({ locale }: { locale: string }) {
  const { installed, install } = useContext(InstallContext);
  const ar = locale === "ar";

  if (installed) {
    return <p role="status" className="text-sm font-semibold text-brand-teal-700">{ar ? "التطبيق مثبت." : "The app is installed."}</p>;
  }
  if (!install) return null;

  return (
    <button type="button" onClick={install} className="inline-flex items-center gap-2 rounded-xl bg-brand-teal-700 px-4 text-sm font-bold text-white">
      <Download className="h-4 w-4" aria-hidden="true" />
      {ar ? "تثبيت من المتصفح" : "Install from browser"}
    </button>
  );
}
