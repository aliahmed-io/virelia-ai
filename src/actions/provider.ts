"use server";

import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { normalizeDigits } from "@/lib/national-id";
import { providerDisplayName, providerLoginKey, validProviderLoginName } from "@/lib/provider-login-name";
import { normalizeProviderWhatsApp } from "@/lib/provider-contact";
import { prisma } from "@/lib/prisma";

type FormResult = { error?: string; message?: string };

export async function manageProviderLogin(locale: string, providerId: string, _state: FormResult, form: FormData): Promise<FormResult> {
  const ar = locale === "ar";
  const admin = await getCurrentUser();
  if (admin?.role !== "ADMIN") return { error: ar ? "هذه الصفحة للمسؤولين." : "Administrator access required." };

  const operation = form.get("operation");
  const name = providerDisplayName(String(form.get("name") ?? ""));
  const loginKey = providerLoginKey(name);
  const accountId = String(form.get("accountId") ?? "");
  const invalid = { error: ar ? "تحقق من بيانات الحساب." : "Check the account details." };
  if (operation !== "create" && operation !== "reset" && operation !== "rename" && operation !== "suspend" && operation !== "resume") return invalid;
  if ((operation === "create" || operation === "rename") && !validProviderLoginName(name)) {
    return { error: ar ? "أدخل اسم الدخول باستخدام الحروف. يمكن إضافة أرقام ومسافات." : "Enter a sign-in name using letters. Numbers and spaces are allowed." };
  }
  if (operation !== "create" && !accountId) return invalid;

  let passwordHash: string | undefined;
  if (operation === "create" || operation === "reset") {
    const password = form.get("password");
    if (typeof password !== "string" || password !== password.trim() || password.length < 8 ||
        Buffer.byteLength(password) > 72) {
      return { error: ar ? "أدخل كلمة مرور من 8 أحرف على الأقل." : "Enter a password of at least 8 characters." };
    }
    const account = operation === "reset" ? await prisma.user.findFirst({
      where: { id: accountId, providerId, role: "PROVIDER" },
      select: { providerLoginName: true, nationalId: true },
    }).catch(() => null) : { providerLoginName: loginKey, nationalId: null };
    if (!account || providerLoginKey(password) === (account.providerLoginName ?? account.nationalId)) {
      return { error: ar ? "اختر كلمة مرور مختلفة عن اسم الدخول." : "Choose a password different from the sign-in name." };
    }
    passwordHash = await bcrypt.hash(password, 12);
  }

  try {
    const changed = await prisma.$transaction(async (tx) => {
      let subjectId = accountId;
      if (operation === "create" && passwordHash) {
        const created = await tx.user.create({
          data: {
            providerLoginName: loginKey, fullNameAr: name, phone: "", passwordHash, role: "PROVIDER", membershipNo: `provider-${randomUUID()}`,
            provider: { connect: { id: providerId } },
          },
          select: { id: true },
        });
        subjectId = created.id;
      } else {
        const account = await tx.user.updateMany({
          where: { id: accountId, providerId, role: "PROVIDER" },
          data: {
            sessionVersion: { increment: 1 },
            passwordHash,
            providerLoginName: operation === "rename" ? loginKey : undefined,
            nationalId: operation === "rename" ? null : undefined,
            fullNameAr: operation === "rename" ? name : undefined,
            isActive: operation === "suspend" ? false : operation === "resume" ? true : undefined,
          },
        });
        if (account.count !== 1) return false;
      }
      await tx.accountEvent.create({
        data: { actorId: admin.userId, subjectId, kind: `PROVIDER_LOGIN_${operation.toUpperCase()}` },
      });
      return true;
    });
    if (!changed) return invalid;
    revalidatePath(`/${ar ? "ar" : "en"}/admin/provider-accounts/${providerId}`);
    const messages = {
      create: ar ? "تم إنشاء حساب دخول للإدراج." : "Listing login created.",
      reset: ar ? "تم تغيير كلمة المرور وإنهاء الجلسات السابقة." : "Password reset and previous sessions ended.",
      rename: ar ? "تم تغيير اسم الدخول." : "Sign-in name updated.",
      suspend: ar ? "تم إيقاف الحساب وإنهاء جلساته." : "Login suspended and sessions ended.",
      resume: ar ? "تم تفعيل الحساب." : "Login reactivated.",
    };
    return { message: messages[operation] };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { error: ar ? "هذا الاسم مستخدم. اختر اسمًا آخر للدخول." : "This name is taken. Choose a different sign-in name." };
    }
    return { error: ar ? "تعذر حفظ الحساب." : "Could not save the login." };
  }
}

export async function updateOwnListing(locale: string, _state: FormResult, form: FormData): Promise<FormResult> {
  const ar = locale === "ar";
  const user = await getCurrentUser();
  if (user?.role !== "PROVIDER" || !user.providerId) {
    return { error: ar ? "سجّل الدخول بحساب الطبيب أو العيادة." : "Sign in with your doctor or clinic account." };
  }
  const providerId = user.providerId;
  const phone = normalizeDigits(String(form.get("phone") ?? "").trim());
  const whatsapp = normalizeProviderWhatsApp(String(form.get("whatsapp") ?? "").trim());
  const addressAr = String(form.get("addressAr") ?? "").trim();
  const addressEn = String(form.get("addressEn") ?? "").trim();
  const workingHoursAr = String(form.get("workingHoursAr") ?? "").trim();
  const workingHoursEn = String(form.get("workingHoursEn") ?? "").trim();
  if (!/^[\d+() -]{7,30}$/.test(phone) || phone.replace(/\D/g, "").length < 7 ||
      !/^[1-9]\d{6,14}$/.test(whatsapp) || !addressAr ||
      [addressAr, addressEn, workingHoursAr, workingHoursEn].some((value) => value.length > 300)) {
    return { error: ar ? "تحقق من الهاتف وواتساب والعنوان. الحد الأقصى للعناوين والمواعيد 300 حرف." :
      "Check the phone, WhatsApp number and address. Addresses and hours are limited to 300 characters." };
  }
  try {
    const updated = await prisma.$transaction(async (tx) => {
      const accounts = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "User"
        WHERE "id" = ${user.userId} AND "providerId" = ${providerId} AND "role" = 'PROVIDER'
          AND "isActive" = TRUE AND "isDeceased" = FALSE AND "sessionVersion" = ${user.version}
        FOR UPDATE
      `;
      if (!accounts.length) return false;
      await tx.provider.update({
        where: { id: providerId },
        data: { phone, whatsapp, addressAr, addressEn, workingHoursAr: workingHoursAr || null, workingHoursEn: workingHoursEn || null },
      });
      await tx.accountEvent.create({
        data: { actorId: user.userId, subjectId: user.userId, kind: "PROVIDER_LISTING_UPDATED" },
      });
      return true;
    });
    if (!updated) return { error: ar ? "سجّل الدخول مرة أخرى." : "Sign in again to make changes." };
    revalidatePath("/[locale]/provider", "page");
    revalidatePath("/[locale]/directory", "page");
    revalidatePath("/[locale]/providers/[slug]", "page");
    return { message: ar ? "تم حفظ بيانات الإدراج." : "Listing details saved." };
  } catch {
    return { error: ar ? "تعذر حفظ بيانات الإدراج." : "Could not save the listing details." };
  }
}
