import { TECH_SUPPORT_CONTACTS } from "@/lib/constants";

export default async function PrivacyPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const ar = locale === "ar";
  const sections = ar ? [
    ["بيانات الحساب وسجل المريض", "يستخدم صحة الأسرة بيانات الهوية والاتصال لتسجيل الدخول وإدارة العضوية. تُحفظ بيانات أفراد الأسرة المرتبطين بالحساب والمستندات الطبية التي ترفعها على خادم صحة الأسرة. يمكنك حذف المستندات من سجل المريض."],
    ["التواصل مع مقدمي الخدمة", "تفتح روابط الهاتف وواتساب تطبيقات خارجية. تخضع المعلومات التي ترسلها عبرها لممارسات الخصوصية لدى تلك الخدمات والجهات التي تتواصل معها."],
    ["الوصول إلى بياناتك أو حذفها", "لحذف حساب المريض والمستندات والتابعين المرتبطين به، افتح أمان الحساب في سجل المريض. لطلب نسخة من بياناتك أو تصحيحها أو للمساعدة في الوصول إلى حسابك، اتصل بالدعم الفني. لا ترسل كلمة المرور أو المستندات الطبية أو الرقم القومي في رسالتك الأولى."],
  ] : [
    ["Accounts and patient records", "Family Health uses identity and contact details for sign-in and membership management. Family Health stores the details of family members linked to your account and the medical documents you upload on its server. You can delete uploaded documents from Patient Records."],
    ["Contacting providers", "Phone and WhatsApp links open external services. Information you send through them is subject to the privacy practices of those services and the people or organizations you contact."],
    ["Accessing or deleting your data", "Open Account security in Patient Records to delete your patient account, uploaded documents and linked dependents. Contact support to request a copy or correction of your data, or for help accessing your account. Keep passwords, medical documents, and national ID numbers out of your initial message."],
  ];

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <h1>{ar ? "الخصوصية وطلبات البيانات" : "Privacy and data requests"}</h1>
      {sections.map(([title, description]) => (
        <section key={title} className="mt-6">
          <h2 className="text-lg font-bold">{title}</h2>
          <p className="mt-2 leading-relaxed text-slate-700">{description}</p>
        </section>
      ))}
      <ul className="mt-4 flex flex-wrap gap-4">
        {TECH_SUPPORT_CONTACTS.map(({ phone, telUrl }) => (
          <li key={phone}>
            <a href={telUrl} className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 bg-white px-4 font-semibold text-brand-teal-700">
              <bdi dir="ltr">{phone}</bdi>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
