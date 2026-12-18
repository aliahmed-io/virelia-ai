import React from "react";
import { notFound } from "next/navigation";
import { getProviderBySlug } from "@/lib/data";
import { ProviderDetailView } from "@/components/provider/ProviderDetailView";

interface ProviderDetailPageProps {
  params: Promise<{ locale: string; slug: string }>;
}

export default async function ProviderDetailPage({ params }: ProviderDetailPageProps) {
  const { locale, slug } = await params;
  const provider = await getProviderBySlug(slug);

  if (!provider) {
    notFound();
  }


  return (
    <ProviderDetailView
      provider={provider}
      locale={locale}
    />
  );
}
