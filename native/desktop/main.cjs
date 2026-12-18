const { app, BrowserWindow, dialog, shell } = require("electron");
const { join } = require("node:path");
const { origin } = require("./server.json");

function isAppUrl(value) {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return url.origin === origin && !url.username && !url.password;
}

function openExternal(url) {
  const target = URL.canParse(url) ? new URL(url) : null;
  if (!target) return;
  const allowedOrigins = ["https://wa.me", "https://play.google.com", "https://apps.apple.com"];
  if ((allowedOrigins.includes(target.origin) && !target.username && !target.password) ||
      (target.protocol === "tel:" && /^\+?[0-9]+$/.test(target.pathname))) {
    void shell.openExternal(target.href).catch(() => {});
  }
}

app.whenReady().then(() => {
  const window = new BrowserWindow({
    title: "Family Health",
    icon: join(__dirname, "icon.png"),
    width: 1150,
    height: 820,
    autoHideMenuBar: true,
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true },
  });

  const contents = window.webContents;
  contents.session.setPermissionRequestHandler((_contents, _permission, respond) => respond(false));
  contents.session.setPermissionCheckHandler(() => false);
  contents.on("will-navigate", (event) => {
    if (isAppUrl(event.url)) return;
    event.preventDefault();
    openExternal(event.url);
  });
  contents.on("will-redirect", (event) => {
    if (!isAppUrl(event.url)) event.preventDefault();
  });
  contents.setWindowOpenHandler(({ url }) => {
    if (isAppUrl(url)) {
      void contents.loadURL(url).catch(() => {});
    } else {
      openExternal(url);
    }
    return { action: "deny" };
  });

  window.loadURL(origin).catch(() => {
    if (!window.isDestroyed()) {
      dialog.showMessageBoxSync(window, {
        type: "error",
        message: "تعذر الاتصال بخادم صحة الأسرة | Could not connect to Family Health",
        detail: "تحقق من الإنترنت وأعد فتح التطبيق. Check your internet connection and reopen the app.",
      });
      window.close();
    }
  });
});

app.on("window-all-closed", () => app.quit());
