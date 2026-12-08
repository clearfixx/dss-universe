"use client";

/**
 * Preview runtime: renders one registered prototype inside the current
 * document with the chosen design scope. It runs in the standalone preview
 * route (a separate document), so no Command Deck styles or scopes leak in.
 * Legacy is genuinely unscoped; v1 and Kanagawa use the real DesignScope.
 */
import { Component, createElement, lazy, Suspense, type ComponentType, type ReactNode } from "react";

import { DesignScope } from "@/components/ui/design-scope";
import { ErrorState, LoadingState, Skeleton } from "@/components/ui/feedback";
import { PROTOTYPE_REGISTRY } from "@/features/design-prototypes/registry";
import type { PrototypeProps, PrototypeScope } from "@/features/design-prototypes/types";

// One lazy component per registered prototype, created once at module load (a new one per render would remount it).
const lazyPrototypes: ReadonlyMap<string, ComponentType<PrototypeProps>> = new Map(
  PROTOTYPE_REGISTRY.map((entry) => [entry.metadata.id, lazy(entry.load)] as const),
);

class PrototypeBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed) {
      return (
        <ErrorState role="alert" className="m-4">
          <p className="font-medium">The prototype failed to render</p>
        </ErrorState>
      );
    }
    return this.props.children;
  }
}

function Loading() {
  return (
    <LoadingState aria-label="Loading prototype" className="space-y-3 p-6">
      <Skeleton className="h-8 w-1/3" />
      <Skeleton className="h-40 w-full" />
    </LoadingState>
  );
}

/** Takes the id (not the entry): functions cannot cross the server/client boundary, so the registry is resolved here. */
export function PrototypeRuntime({ id, scope, scenario }: { id: string; scope: PrototypeScope; scenario: string }) {
  const prototype = lazyPrototypes.get(id);
  if (!prototype) return null;
  const content = (
    <div className="min-h-dvh bg-background text-foreground" data-prototype-id={id} data-prototype-scope={scope}>
      <PrototypeBoundary>
        <Suspense fallback={<Loading />}>
          {createElement(prototype, { scenario })}
        </Suspense>
      </PrototypeBoundary>
    </div>
  );
  return scope === "legacy" ? content : <DesignScope revision={scope}>{content}</DesignScope>;
}
