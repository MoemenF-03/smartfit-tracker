import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { TemplateBuilder } from "@/components/nutrition/template-builder";
import { isAiConfigured } from "@/lib/ai/gemini";
import { requireOnboardedProfile } from "@/lib/auth";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("templates");
  return { title: t("newTemplate") };
}

export default async function NewMealTemplatePage() {
  const tpl = await getTranslations("templates");
  await requireOnboardedProfile();

  return (
    <div className="space-y-5">
      <Link
        href="/nutrition/templates"
        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-fg-muted transition-colors hover:text-fg"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        {tpl("title")}
      </Link>

      <TemplateBuilder aiEnabled={isAiConfigured} />
    </div>
  );
}
