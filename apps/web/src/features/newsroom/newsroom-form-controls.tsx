/**
 * Plain form controls for the News editor, styled like the surrounding panels.
 * They replace design-system primitives that main no longer ships.
 */
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";

const field =
  "h-9 w-full rounded-md border border-white/10 bg-slate-950 px-3 text-sm text-slate-100 disabled:opacity-60";

export function NativeSelect(props: SelectHTMLAttributes<HTMLSelectElement>) {
  const { className, ...rest } = props;
  return <select {...rest} className={className ?? field} />;
}

export function Checkbox(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      type="checkbox"
      {...props}
      className="size-4 accent-cyan-400 disabled:opacity-60"
    />
  );
}

export function StatusNote({ children }: { children: ReactNode }) {
  return (
    <p
      role="status"
      className="rounded-xl border border-amber-400/20 bg-amber-400/10 p-3 text-sm text-amber-200"
    >
      {children}
    </p>
  );
}
