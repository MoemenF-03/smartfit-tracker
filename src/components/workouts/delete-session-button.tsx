"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";

import { deleteSession } from "@/app/(app)/workouts/actions";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";

export function DeleteSessionButton({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const tt = useTranslations("toasts");
  const tw = useTranslations("workouts");
  const tc = useTranslations("common");
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function confirm() {
    startTransition(async () => {
      const result = await deleteSession(id);
      if (!result.ok) {
        toast.error(tt("deleteFailed"), tt(result.error));
        setOpen(false);
        return;
      }
      toast.success(tt("workoutDeleted"), name);
      router.push("/workouts");
    });
  }

  return (
    <>
      <Button
        variant="danger"
        size="sm"
        onClick={() => setOpen(true)}
        icon={<Trash2 className="size-3.5" aria-hidden="true" />}
      >
        {tc("delete")}
      </Button>

      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        onConfirm={confirm}
        loading={pending}
        title={tw("deleteTitle")}
        description={tw("deleteSessionBody", { name })}
      />
    </>
  );
}
