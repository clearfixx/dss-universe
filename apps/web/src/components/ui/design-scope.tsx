"use client";

import { createContext, useContext, type ComponentPropsWithoutRef, type PropsWithChildren } from "react";

export type DesignRevision = "v1" | "kanagawa";

const DesignScopeContext = createContext<DesignRevision | undefined>(undefined);

/** Explicit opt-in boundary; React context follows children through portals. */
type DesignScopeProps = PropsWithChildren<ComponentPropsWithoutRef<"div"> & { as?: "div" | "header" | "aside"; revision?: DesignRevision }>;

export function DesignScope({ children, as: Surface = "div", revision = "v1", ...props }: DesignScopeProps) {
  return (
    <DesignScopeContext.Provider value={revision}>
      <Surface {...props} data-dss-design={revision}>{children}</Surface>
    </DesignScopeContext.Provider>
  );
}

export function useDesignScope() {
  return useContext(DesignScopeContext);
}
