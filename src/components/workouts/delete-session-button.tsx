"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";

import { deleteSession } from "@/app/(app)/workouts/actions";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";

export function DeleteSessionButton({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function confirm() {
    startTransition(async () => {
      const result = await deleteSession(id);
      if (!result.ok) {
        toast.error("Couldn't delete", result.error);
        setOpen(false);
        return;
      }
      toast.success("Workout deleted", name);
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
        Delete
      </Button>

      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        onConfirm={confirm}
        loading={pending}
        title="Delete this workout?"
        description={`"${name}" and every set inside it will be permanently removed. This can't be undone.`}
      />
    </>
  );
}
