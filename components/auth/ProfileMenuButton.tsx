"use client";
// The avatar button and its menu (components/auth/ProfileMenu.tsx). Closes on Escape or a click outside.
import { useEffect, useRef, useState } from "react";
import { signOut } from "@/app/auth-actions";
import { DemoSwitch } from "./DemoSwitch";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

export function ProfileMenuButton({ name, role, demo }: { name: string; role: string; demo: boolean }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onDown = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onDown);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Profile: ${name}`}
        className="flex size-10 items-center justify-center rounded-full bg-primary text-[15px] font-bold text-on-strong hover:bg-primary-hover focus-visible:ring-4 focus-visible:ring-primary-soft"
        data-testid="profile-button"
      >
        {initials(name)}
      </button>
      {open && (
        <div
          role="menu"
          aria-label="Profile"
          className="absolute top-12 right-0 z-50 flex w-[280px] flex-col gap-3 rounded-[16px] border border-line bg-surface px-4 py-4 shadow-card"
          data-testid="signed-in-user"
        >
          <div className="flex flex-col leading-tight">
            <span className="text-[16px] font-semibold text-ink">{name}</span>
            <span className="text-[13px] text-primary-ink">{role}</span>
          </div>
          {/* Keyed by the stored value, so a refresh always shows what is saved; the menu itself stays open. */}
          <DemoSwitch key={String(demo)} initial={demo} />
          <form action={signOut}>
            <button
              type="submit"
              className="tap inline-flex w-full items-center justify-center rounded-[var(--fl-radius-md)] border border-line-strong bg-surface px-3 text-[15px] font-semibold text-ink hover:bg-surface-2"
            >
              Sign out
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
