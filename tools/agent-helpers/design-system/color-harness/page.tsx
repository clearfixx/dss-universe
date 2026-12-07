"use client";

// Temporary acceptance harness for C-01 (never shipped): copy to apps/web/src/app/ds-color-harness/page.tsx
// while testing real components in legacy (no scope), v1 and Kanagawa, then delete the copy.
import { Alert, AlertTitle } from "@/components/ui/feedback";
import { AvatarGroup } from "@/components/ui/avatar-group";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DesignScope } from "@/components/ui/design-scope";
import { Input } from "@/components/ui/input";

function Block({ id }: { id: "legacy" | "v1" | "kanagawa" }) {
  const body = (
    <div className="space-y-4 rounded-lg border border-border bg-background p-4 text-foreground" data-block={id}>
      <div className="flex flex-wrap gap-2 rounded-lg bg-card p-3">
        <Button id={`${id}-default`}>Primary</Button>
        <Button id={`${id}-tinted`} variant="destructive">Tinted</Button>
        <Button id={`${id}-solid`} variant="destructive-solid">Delete</Button>
        <Button id={`${id}-solid-disabled`} variant="destructive-solid" disabled>Disabled</Button>
        <Button id={`${id}-outline`} variant="outline">Outline</Button>
        <Input id={`${id}-input`} className="w-40" defaultValue="Field" />
      </div>
      <div className="flex flex-wrap gap-2 rounded-lg bg-card p-3">
        <Badge variant="destructive">Error</Badge><Badge variant="success">Ok</Badge><Badge variant="warning">Warn</Badge><Badge variant="info">Info</Badge>
        <AvatarGroup surface="card" members={[{ id: "a", name: "Олена Іваненко" }, { id: "b", name: "Petro S" }, { id: "c", name: "Марія К" }, { id: "d", name: "John" }, { id: "e", name: "Іра" }]} />
      </div>
      <div className="grid gap-2 rounded-lg bg-card p-3">
        {(["destructive", "success", "warning", "info"] as const).map((variant) => <Alert key={variant} variant={variant}><AlertTitle>{variant} title</AlertTitle>Body text</Alert>)}
      </div>
    </div>
  );
  return id === "legacy" ? body : <DesignScope revision={id}>{body}</DesignScope>;
}

export default function Page() {
  return <div className="grid gap-4 p-6 lg:grid-cols-3"><Block id="legacy" /><Block id="v1" /><Block id="kanagawa" /></div>;
}
