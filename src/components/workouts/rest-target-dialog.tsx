"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { Segmented, type SegmentedOption } from "@/components/ui/segmented";
import { formatDuration } from "@/lib/format";
import { clampRestTarget, REST_PRESETS, REST_TARGET_MAX, REST_TARGET_MIN } from "@/lib/rest";

const PRESET_OPTIONS: readonly SegmentedOption<string>[] = REST_PRESETS.map((seconds) => ({
  value: String(seconds),
  label: formatDuration(seconds),
}));

/**
 * Sets the saved rest default for one exercise.
 *
 * Performs no I/O and imports no server module: it hands seconds back to the
 * live session, which applies them instantly and fire-and-forgets the persist.
 * A round trip has no business standing between a lifter and their next set.
 */
export function RestTargetDialog({
  open,
  onClose,
  exerciseName,
  targetSeconds,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  exerciseName: string;
  targetSeconds: number;
  onSave: (seconds: number) => void;
}) {
  // One source of truth: the presets write into the same box the user can type
  // in, so the two controls can never disagree about what will be saved.
  const [raw, setRaw] = useState(String(targetSeconds));

  useEffect(() => {
    if (open) setRaw(String(targetSeconds));
  }, [open, targetSeconds]);

  const trimmed = raw.trim();
  const parsed = Number(trimmed);
  const valid =
    trimmed !== "" && Number.isFinite(parsed) && parsed >= REST_TARGET_MIN && parsed <= REST_TARGET_MAX;
  const presetValue = valid && REST_PRESETS.includes(Math.round(parsed)) ? String(Math.round(parsed)) : "";

  function save() {
    if (!valid) return;
    onSave(clampRestTarget(parsed));
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Rest target"
      description={`How long you want between sets of ${exerciseName}. Saved for this exercise, so it is already set next time.`}
      className="max-w-md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={!valid}>
            Save target
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="-mx-1 overflow-x-auto px-1 pb-1 scrollbar-none">
          <Segmented
            options={PRESET_OPTIONS}
            value={presetValue}
            onChange={setRaw}
            ariaLabel="Rest target presets"
          />
        </div>

        <Input
          type="number"
          inputMode="numeric"
          min={REST_TARGET_MIN}
          max={REST_TARGET_MAX}
          step={5}
          value={raw}
          onChange={(event) => setRaw(event.target.value)}
          label="Or set your own"
          suffix="s"
          hint={`${REST_TARGET_MIN}–${REST_TARGET_MAX} seconds. The countdown is a target — the rest actually recorded is always the real gap between your sets.`}
          error={trimmed !== "" && !valid ? `Enter a rest between ${REST_TARGET_MIN} and ${REST_TARGET_MAX} seconds.` : undefined}
        />
      </div>
    </Modal>
  );
}
