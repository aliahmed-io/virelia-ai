import Link from "next/link";
import { TECH_SUPPORT_CONTACTS } from "@/lib/constants";

export default async function AccessPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const ar = locale === "ar";
  const requests = [
    {
      id: "patient",
      title: ar ? "حساب مريض" : "Patient account",
      description: ar
        ? "اطلب من فريق الدعم تفعيل حسابك. بعد التفعيل، سجّل الدخول بالرقم القومي المكوّن من 14 رقمًا وكلمة المرور التي حصلت عليها عند إعداد الحساب."
        : "Ask support to set up your account. Once it is ready, sign in with your 14-digit National ID and the password you received during setup.",
      message: ar ? "مرحبًا، أريد معرفة خطوات تفعيل حساب مريض." : "Hello, how can I request a patient account?",
    },
    {
      id: "provider",
      title: ar ? "إدراج طبيب أو عيادة" : "List a doctor or clinic",
      description: ar
        ? "اطلب من فريق الدعم إدراج الطبيب أو العيادة في الدليل. يراجع فريق الإدارة البيانات وينشر الإدراج."
        : "Ask support about joining the directory. An administrator reviews the details and publishes the listing.",
      message: ar ? "مرحبًا، أريد معرفة خطوات إدراج طبيب أو عيادة في الدليل." : "Hello, how can I list a doctor or clinic in the directory?",
    },
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <h1>{ar ? "حسابات المرضى وإدراج الأطباء والعيادات" : "Patient accounts and provider listings"}</h1>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {requests.map(({ id, title, description, message }) => (
          <section key={id} id={id} className="scroll-mt-24 space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-lg font-bold">{title}</h2>
            <p className="text-sm leading-6 text-slate-700">{description}</p>
            <ul className="space-y-2">
              {TECH_SUPPORT_CONTACTS.map(({ whatsappUrl, display }) => (
                <li key={display}>
                  <a href={`${whatsappUrl}?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer"
                    className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand-teal-800 underline">
                    {ar ? "الدعم عبر واتساب" : "WhatsApp support"} <bdi dir="ltr">{display}</bdi>
                  </a>
                </li>
              ))}
            </ul>
            {id === "patient" && (
              <Link href={`/${locale}/login`} className="inline-block text-sm font-semibold text-brand-teal-800 underline">
                {ar ? "لدي حساب بالفعل" : "I already have an account"}
              </Link>
            )}
            {id === "provider" && (
              <Link href={`/${locale}/provider`} className="inline-block text-sm font-semibold text-brand-teal-800 underline">
                {ar ? "دخول الأطباء والعيادات" : "Doctor and clinic sign-in"}
              </Link>
            )}
          </section>
        ))}
      </div>
      <p className="mt-4 text-sm text-slate-700">
        {ar ? "احرص على عدم مشاركة الرقم القومي أو كلمة المرور أو الملفات الطبية عبر واتساب."
          : "Keep National IDs, passwords and medical files out of WhatsApp messages."}
      </p>
      <Link href={`/${locale}/admin`} className="mt-5 inline-block text-sm font-semibold text-brand-teal-800 underline">
        {ar ? "دخول مسؤولي الإدارة" : "Administrator sign-in"}
      </Link>
    </div>
  );
}
