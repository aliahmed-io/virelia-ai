import React from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { listPatientDocuments } from "@/lib/patient-documents";
import { PatientDocumentsManager } from "@/components/portal/PatientDocumentsManager";
import { AccountSettings } from "@/components/auth/AccountSettings";
import { accountHome } from "@/lib/account-role";

interface PortalPageProps {
  params: Promise<{ locale: string }>;
}

export default async function PortalPage({ params }: PortalPageProps) {
  const { locale } = await params;
  const isAr = locale === "ar";

  const session = await getCurrentUser();
  if (!session) {
    redirect(`/${locale}/login?redirect=/${locale}/portal`);
  }

  if (session.role !== "PATIENT") redirect(accountHome(locale, session.role));

  const documents = await listPatientDocuments(session.userId);

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <h1>{isAr ? "سجل المريض" : "Patient records"}</h1>
        <p className="mt-2 text-sm text-slate-600">
          {isAr ? "احفظ تقاريرك ونتائج التحاليل والأشعة مجانًا في سجل خاص." : "Save reports, test results and scans in your free, private record."}
        </p>
      </div>
      <PatientDocumentsManager documents={documents} locale={locale} />
      <AccountSettings locale={locale} canClose />
    </div>
  );
}
