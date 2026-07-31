"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { LogOut } from "lucide-react";

import { signOutAction } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";

export function SignOutButton() {
  const [pending, startTransition] = useTransition();
  const t = useTranslations("auth");

  return (
    <Button
      variant="outline"
      loading={pending}
      onClick={() => startTransition(() => signOutAction())}
      icon={<LogOut className="size-4" aria-hidden="true" strokeWidth={1.85} />}
    >
      {t("signOut")}
    </Button>
  );
}
