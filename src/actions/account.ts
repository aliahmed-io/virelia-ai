"use server";

import { deletePatientDocumentObjectsForAccount } from "@/lib/patient-documents";

import bcrypt from "bcryptjs";
import { createHash } from "node:crypto";
import { redirect } from "next/navigation";
import { clearSessionCookie, getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { providerLoginKey } from "@/lib/provider-login-name";

export async function recoverAccount(locale: string, _state: string | null, form: FormData) {
  const lang = locale === "en" ? "en" : "ar";
  const ar = lang === "ar";
  const code = String(form.get("code") ?? "").trim();
  const password = form.get("password");
  if (typeof password !== "string" || password.length < 14 || Buffer.byteLength(password) > 72 ||
    password !== form.get("confirmPassword")) {
    return ar ? "استخدم كلمة مرور من 14 حرفاً على الأقل وتأكد من تطابقها." :
      "Use at least 14 characters and make sure both passwords match.";
  }
  const invalid = ar ? "رمز الاستعادة غير صالح أو انتهت صلاحيته." : "The recovery code is invalid or expired.";
  if (!/^[A-Za-z0-9_-]{32}$/.test(code)) return invalid;
  const codeHash = createHash("sha256").update(code).digest("hex");
  try {
    const grant = await prisma.passwordRecovery.findUnique({
      where: { codeHash },
      include: { user: { select: { nationalId: true } } },
    });
    if (!grant || grant.expiresAt <= new Date() || (grant.user.nationalId && password.includes(grant.user.nationalId))) return invalid;
    const passwordHash = await bcrypt.hash(password, 12);
    await prisma.$transaction(async (tx) => {
      const updated = await tx.user.updateMany({
        where: { id: grant.userId, isActive: true, isDeceased: false, sessionVersion: grant.sessionVersion },
        data: { passwordHash, sessionVersion: { increment: 1 } },
      });
      if (!updated.count) throw new Error("Recovery version changed");
      const consumed = await tx.passwordRecovery.deleteMany({ where: { codeHash, expiresAt: { gt: new Date() } } });
      if (!consumed.count) throw new Error("Recovery code expired");
      await tx.accountEvent.create({
        data: { actorId: grant.userId, subjectId: grant.userId, kind: "PASSWORD_RECOVERED" },
      });
    });
  } catch {
    return invalid;
  }
  await clearSessionCookie();
  redirect(`/${lang}/login`);
}

export async function manageAccount(locale: string, _state: string | null, form: FormData) {
  const lang = locale === "en" ? "en" : "ar";
  const ar = lang === "ar";
  const session = await getCurrentUser();
  const currentPassword = form.get("currentPassword");
  const operation = form.get("operation");
  const invalid = ar ? "تحقق من كلمة المرور الحالية." : "Check your current password.";
  if (!session || typeof currentPassword !== "string" || Buffer.byteLength(currentPassword) > 72) return invalid;
  if (operation !== "password" && operation !== "revoke" && operation !== "close") return invalid;
  if (operation === "close" && (session.role !== "PATIENT" || form.get("confirmClosure") !== "on")) {
    return ar ? "أكد حذف الحساب للمتابعة." : "Confirm account deletion to continue.";
  }

  const newPassword = form.get("newPassword");
  const minLength = session.role === "PROVIDER" ? 8 : 14;
  if (operation === "password" && (typeof newPassword !== "string" || newPassword.length < minLength ||
    Buffer.byteLength(newPassword) > 72 || (session.nationalId && newPassword.includes(session.nationalId)) ||
    newPassword === currentPassword || newPassword !== form.get("confirmPassword"))) {
    return ar ? `استخدم كلمة مرور جديدة من ${minLength} أحرف على الأقل وتأكد من تطابقها.` :
      `Use a different password of at least ${minLength} characters and make sure both entries match.`;
  }

  try {
    const account = await prisma.user.findUnique({
      where: { id: session.userId, isActive: true, isDeceased: false, sessionVersion: session.version },
      select: { passwordHash: true, sessionVersion: true, providerLoginName: true },
    });
    if (!account || !(await bcrypt.compare(currentPassword, account.passwordHash))) return invalid;
    if (operation === "password" && account.providerLoginName && providerLoginKey(newPassword as string) === account.providerLoginName) {
      return ar ? "اختر كلمة مرور مختلفة عن اسم الدخول." : "Choose a password different from the sign-in name.";
    }
    const passwordHash = operation === "password" ? await bcrypt.hash(newPassword as string, 12) : undefined;
    await prisma.$transaction(async (tx) => {
      const changed = await tx.user.updateMany({
        where: {
          id: session.userId, role: session.role, isActive: true, isDeceased: false,
          sessionVersion: account.sessionVersion,
          passwordHash: account.passwordHash,
        },
        data: { passwordHash, sessionVersion: { increment: 1 } },
      });
      if (changed.count !== 1) throw new Error("Account changed");
      if (operation === "close") {
        await deletePatientDocumentObjectsForAccount(tx, session.userId);
        // Older booking rows may contain a copy of the patient's identity.
        await tx.bookingLog.deleteMany({ where: { userId: session.userId } });
        await tx.user.delete({ where: { id: session.userId } });
      }
      await tx.accountEvent.create({
        data: {
          actorId: session.userId,
          subjectId: session.userId,
          kind: operation === "close" ? "ACCOUNT_CLOSED" : operation === "password" ? "PASSWORD_CHANGED" : "SESSIONS_REVOKED",
        },
      });
    });
  } catch {
    return ar ? "تعذر إكمال الطلب. حاول مرة أخرى أو اتصل بالدعم." :
      "Couldn't complete the request. Try again or contact support.";
  }

  await clearSessionCookie();
  redirect(`/${lang}/login`);
}
