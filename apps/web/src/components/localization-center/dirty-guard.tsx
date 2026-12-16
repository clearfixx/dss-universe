"use client";

import Link from "next/link";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

/**
 * Unsaved-changes guard for the Localization Center (LOC-04G G5). The editor
 * reports whether it has a draft; navigation and filter submits ask before
 * discarding it. Nothing is ever saved or kept in browser storage.
 */
const CONFIRM_TEXT = "Є незбережені зміни перекладу. Перейти і втратити їх?";

type GuardContext = {
  dirty: boolean;
  setDirty: (value: boolean) => void;
};

const Ctx = createContext<GuardContext>({ dirty: false, setDirty: () => {} });

export function DirtyGuardProvider({ children }: { children: ReactNode }) {
  const [dirty, setDirtyState] = useState(false);
  const setDirty = useCallback((value: boolean) => setDirtyState(value), []);

  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const value = useMemo(() => ({ dirty, setDirty }), [dirty, setDirty]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Called by the editor: reports its dirty state and clears it on unmount. */
export function useReportDirty(dirty: boolean) {
  const { setDirty } = useContext(Ctx);
  useEffect(() => {
    setDirty(dirty);
    return () => setDirty(false);
  }, [dirty, setDirty]);
}

function confirmDiscard(dirty: boolean): boolean {
  return !dirty || window.confirm(CONFIRM_TEXT);
}

export function GuardedLink({
  href,
  className,
  children,
  ...rest
}: {
  href: string;
  className?: string;
  children: ReactNode;
} & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href">) {
  const { dirty } = useContext(Ctx);
  return (
    <Link
      href={href}
      className={className}
      {...rest}
      onClick={(event) => {
        if (!confirmDiscard(dirty)) event.preventDefault();
      }}
    >
      {children}
    </Link>
  );
}

export function GuardedForm({
  children,
  ...rest
}: { children: ReactNode } & React.FormHTMLAttributes<HTMLFormElement>) {
  const { dirty } = useContext(Ctx);
  return (
    <form
      {...rest}
      onSubmit={(event) => {
        if (!confirmDiscard(dirty)) event.preventDefault();
      }}
    >
      {children}
    </form>
  );
}
