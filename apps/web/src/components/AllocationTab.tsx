"use client";
import { useEffect, useRef } from "react";

export function AllocationTab({ label, active, onSelect }: {
  label: string;
  active: boolean;
  onSelect: () => void;
}) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (active) button.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [active]);
  return <button ref={button} type="button" aria-pressed={active} onClick={onSelect}>{label}</button>;
}
