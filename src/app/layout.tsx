import React from "react";
import "./globals.css";

export const metadata = {
  title: "Family Health | صحة الأسرة — رعاية شاملة لكل جيل",
  description: "دليلك الشامل للخدمات الطبية | Medical directory and patient records",
  manifest: "/manifest.json",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
