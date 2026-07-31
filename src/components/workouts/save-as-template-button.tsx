"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { ClipboardList } from "lucide-react";

import { createTemplateFromSession } from "@/app/(app)/workouts/templates/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import type { FieldErrors } from "@/lib/validation";

/**
 * Turns a finished session into a blueprint.
 *
 * Sends only the session id and a name. The page rendering this button already
 * holds the whole session, but handing that back to the server would be exactly
 * the untrusted round trip the action is designed to avoid — it re-reads the
 * sets itself and derives the targets from what was actually performed.
 */
export function SaveAsTemplateButton({
  sessionId,
  defaultName,
}: {
  sessionId: string;
  defaultName: string;
}) {
  const router = useRouter();
  const tw = useTranslations("workouts");
  const tc = useTranslations("common");
  const tpl = useTranslations("templates");
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(defaultName);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>();
  const [pending, startTransition] = useTransition();

  function openDialog() {
    setName(defaultName);
    setFieldErrors(undefined);
    setOpen(true);
  }

  function save() {
    startTransition(async () => {
      const result = await createTemplateFromSession(sessionId, name);

      if (!result.ok) {
        setFieldErrors(result.fieldErrors);
        toast.error(tpl("saveFailedTitle"), result.error);
        return;
      }

      toast.success(tpl("templateSaved"), tpl("startFromItBody"));
      router.push("/workouts/templates");
    });
  }

  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        onClick={openDialog}
        icon={<ClipboardList className="size-3.5" aria-hidden="true" />}
      >
        {tw("saveAsTemplate")}
      </Button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={tw("saveAsTemplate")}
        description={tw("saveAsTemplateBody")}
        className="max-w-md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={pending}>
              {tc("cancel")}
            </Button>
            <Button onClick={save} loading={pending} disabled={!name.trim()}>
              {tpl("saveTemplate")}
            </Button>
          </>
        }
      >
        <Input
          label={tw("templateName")}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={tw("legDayPlaceholder")}
          error={fieldErrors?.name}
          hint={tw("weightsNeverCopied")}
        />
      </Modal>
    </>
  );
}
