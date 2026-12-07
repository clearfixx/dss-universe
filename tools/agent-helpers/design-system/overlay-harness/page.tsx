"use client";

// Temporary acceptance harness for DS-B Final (never shipped): copy to
// apps/web/src/app/ds-overlay-harness/page.tsx while testing nested overlays in a real
// browser, then delete the copy. It covers Select, Dropdown and Tooltip inside Dialog and
// Sheet, in the Kanagawa and v1 scopes, with ids the browser checks use.
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { DesignScope } from "@/components/ui/design-scope";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

function Nested({ label }: { label: string }) {
  const [picked, setPicked] = useState("none");
  return (
    <div className="flex flex-col gap-3">
      <Select defaultValue="a">
        <SelectTrigger id={`${label}-select`} aria-label={`${label} select`}><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="a">Alpha</SelectItem><SelectItem value="b">Beta</SelectItem></SelectContent>
      </Select>
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button id={`${label}-menu`} variant="outline">Menu</Button></DropdownMenuTrigger>
        <DropdownMenuContent><DropdownMenuItem onSelect={() => setPicked("one")}>One</DropdownMenuItem><DropdownMenuItem>Two</DropdownMenuItem></DropdownMenuContent>
      </DropdownMenu>
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild><Button id={`${label}-tip`} variant="ghost">Hover me</Button></TooltipTrigger>
          <TooltipContent>Tooltip over {label}</TooltipContent>
        </Tooltip>
      </TooltipProvider>
      <p id={`${label}-picked`}>picked: {picked}</p>
    </div>
  );
}

export default function Page() {
  return (
    <div className="space-y-6 p-8">
      <div className="rounded-lg border p-6">
        <Select defaultValue="a">
          <SelectTrigger id="plain-select" aria-label="plain select"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="a">Alpha</SelectItem><SelectItem value="b">Beta</SelectItem></SelectContent>
        </Select>
      </div>
      {(["kanagawa", "v1"] as const).map((revision) => (
        <DesignScope key={revision} revision={revision} className="flex gap-4 rounded-lg border p-6">
          <Dialog>
            <DialogTrigger asChild><Button id={`${revision}-open-dialog`}>{revision} dialog</Button></DialogTrigger>
            <DialogContent><DialogTitle>Dialog</DialogTitle><DialogDescription>Nested overlays</DialogDescription><Nested label={`${revision}-dialog`} /></DialogContent>
          </Dialog>
          <Sheet>
            <SheetTrigger asChild><Button id={`${revision}-open-sheet`} variant="outline">{revision} sheet</Button></SheetTrigger>
            <SheetContent><SheetTitle>Sheet</SheetTitle><SheetDescription>Nested overlays</SheetDescription><div className="p-4"><Nested label={`${revision}-sheet`} /></div></SheetContent>
          </Sheet>
        </DesignScope>
      ))}
    </div>
  );
}
