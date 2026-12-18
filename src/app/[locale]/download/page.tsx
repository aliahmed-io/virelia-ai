import Link from "next/link";
import { Download, ExternalLink, Globe, Headphones, Monitor, Smartphone } from "lucide-react";
import { TECH_SUPPORT_CONTACTS } from "@/lib/constants";
import { PwaInstallPrompt } from "@/components/pwa/PwaInstallPrompt";

function httpsLink(value: string | undefined, hostname?: string) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password &&
        (!hostname || url.host === hostname)) return url.href;
  } catch {
    // Hide channels until a valid release URL is configured.
  }
  return undefined;
}

export default async function DownloadPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const ar = locale === "ar";
  const downloads = [
    {
      Icon: Smartphone, title: "Android",
      store: { label: "Google Play", url: httpsLink(process.env.APP_GOOGLE_PLAY_URL, "play.google.com") },
      file: { format: "APK", url: httpsLink(process.env.APP_ANDROID_DOWNLOAD_URL) },
      guide: ar ? "افتح الصفحة في Chrome ثم اختر تثبيت التطبيق من القائمة." : "Open this page in Chrome and choose Install app from the menu.",
    },
    {
      Icon: Smartphone, title: "iPhone / iPad",
      store: { label: "App Store", url: httpsLink(process.env.APP_APP_STORE_URL, "apps.apple.com") },
      guide: ar ? "في Safari، افتح قائمة المشاركة واختر إضافة إلى الشاشة الرئيسية، ثم فعّل الفتح كتطبيق ويب." : "In Safari, open Share and choose Add to Home Screen, then turn on Open as Web App.",
    },
    {
      Icon: Monitor, title: "Windows",
      file: { format: "EXE", url: httpsLink(process.env.APP_WINDOWS_DOWNLOAD_URL) },
      guide: ar ? "في Chrome أو Edge، افتح قائمة التطبيقات واختر تثبيت تطبيق صحة الأسرة." : "In Chrome or Edge, use the browser menu to install Family Health as an app.",
    },
    {
      Icon: Monitor, title: "macOS",
      file: { format: "DMG", url: httpsLink(process.env.APP_MACOS_DOWNLOAD_URL) },
      guide: ar ? "في Safari، اختر ملف ← إضافة إلى Dock. يمكنك أيضًا التثبيت عبر Chrome أو Edge." : "In Safari, choose File → Add to Dock. You can also install through Chrome or Edge.",
    },
    {
      Icon: Monitor, title: "Linux",
      file: { format: "AppImage", url: httpsLink(process.env.APP_LINUX_DOWNLOAD_URL) },
      guide: ar ? "استخدم قائمة Chrome أو Edge لتثبيت التطبيق." : "Use the Chrome or Edge browser menu to install the app.",
    },
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <h1>{ar ? "تثبيت البرنامج" : "Install the app"}</h1>
      <p className="mt-2 text-sm text-slate-600">
        {ar ? "اختر جهازك لتثبيت صحة الأسرة. يحتاج الدليل وسجل المريض إلى اتصال بالإنترنت." : "Choose your device to install Family Health. The directory and patient records require an internet connection."}
      </p>
      <section className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-brand-teal-700/20 bg-brand-teal-50 p-5">
        <div>
          <h2 className="flex items-center gap-2 font-bold"><Globe className="h-5 w-5 text-brand-teal-700" aria-hidden="true" />{ar ? "تطبيق الويب" : "Web app"}</h2>
          <p className="mt-2 text-sm text-slate-600">{ar ? "ثبّته من المتصفح أو اتبع خطوات جهازك أدناه." : "Install from your browser or follow the steps for your device below."}</p>
        </div>
        <PwaInstallPrompt locale={locale} />
      </section>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {downloads.map(({ Icon, title, store, file, guide }) => (
          <section key={title} className="rounded-2xl border border-slate-200 bg-white p-5">
            <Icon className="h-6 w-6 text-brand-teal-700" aria-hidden="true" />
            <h2 className="mt-3 font-bold">{title}</h2>
            <p className="mt-2 text-sm text-slate-600">{guide}</p>
            {(store?.url || file?.url) && (
              <div className="mt-4 flex flex-wrap gap-2">
                {store?.url && (
                  <a href={store.url} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand-teal-700 px-4 text-sm font-bold text-white">
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />{store.label}
                  </a>
                )}
                {file?.url && (
                  <a href={file.url} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-brand-teal-700 px-4 text-sm font-bold text-brand-teal-700">
                    <Download className="h-4 w-4" aria-hidden="true" />{ar ? "تنزيل" : "Download"} {file.format}
                  </a>
                )}
              </div>
            )}
          </section>
        ))}
      </div>
      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="flex items-center gap-2 font-bold"><Headphones className="h-5 w-5 text-brand-teal-700" />{ar ? "الدعم الفني" : "Technical support"}</h2>
        <div className="mt-3 flex flex-wrap gap-3">
          {TECH_SUPPORT_CONTACTS.map(({ phone, telUrl, whatsappUrl }) => (
            <div key={phone} className="flex items-center gap-3 rounded-xl border px-3 py-2 text-sm">
              <a href={telUrl} className="font-semibold"><bdi dir="ltr">{phone}</bdi></a>
              <a href={whatsappUrl} target="_blank" rel="noreferrer" className="text-brand-teal-700">{ar ? "واتساب" : "WhatsApp"}</a>
            </div>
          ))}
        </div>
        <Link href={`/${locale}/privacy`} className="mt-4 inline-block text-sm font-semibold text-brand-teal-700 underline">
          {ar ? "الخصوصية وطلبات البيانات" : "Privacy and data requests"}
        </Link>
      </section>
    </div>
  );
}
