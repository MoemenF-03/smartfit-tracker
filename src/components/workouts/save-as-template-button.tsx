"use client";

import { useState, useTransition } from "react";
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
        toast.error("Couldn't save the template", result.error);
        return;
      }

      toast.success("Template saved", "Start your next session from it in one tap.");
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
        Save as template
      </Button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Save as template"
        description="Sets, reps and rest targets are taken from what you actually lifted in this session, so the template is honest rather than aspirational."
        className="max-w-md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button onClick={save} loading={pending} disabled={!name.trim()}>
              Save template
            </Button>
          </>
        }
      >
        <Input
          label="Template name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Leg Day"
          error={fieldErrors?.name}
          hint="Weights are never copied — every future session prefills from your most recent performance."
        />
      </Modal>
    </>
  );
}
