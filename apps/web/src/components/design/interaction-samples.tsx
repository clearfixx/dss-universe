"use client";

import { useState } from "react";

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Breadcrumbs } from "@/components/shell/shell-breadcrumbs";
import { Pagination } from "@/components/ui/pagination";

export function OverlaySamples() {
  const [checked, setChecked] = useState(false);
  const [selection, setSelection] = useState("None");

  return (
    <Card>
      <CardHeader><CardTitle>Portal previews</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Dialog>
            <DialogTrigger asChild><Button type="button">Open dialog</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Demo dialog</DialogTitle><DialogDescription>Check focus, backdrop and the shared surface. No changes are persisted.</DialogDescription></DialogHeader>
              <DialogFooter><DialogClose asChild><Button type="button" variant="outline">Close preview</Button></DialogClose></DialogFooter>
            </DialogContent>
          </Dialog>
          <Sheet>
            <SheetTrigger asChild><Button type="button" variant="outline">Open sheet</Button></SheetTrigger>
            <SheetContent>
              <SheetHeader><SheetTitle>Demo sheet</SheetTitle><SheetDescription>Context follows this portal.</SheetDescription></SheetHeader>
              <SheetFooter><SheetClose asChild><Button type="button" variant="outline">Close sheet preview</Button></SheetClose></SheetFooter>
            </SheetContent>
          </Sheet>
          <Popover>
            <PopoverTrigger asChild><Button type="button" variant="outline">Open popover</Button></PopoverTrigger>
            <PopoverContent aria-label="Demo popover">
              <p className="mb-3">Contextual information stays in the preview.</p>
              <PopoverClose asChild><Button type="button" variant="outline">Close popover</Button></PopoverClose>
            </PopoverContent>
          </Popover>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild><Button type="button" variant="outline">Tooltip example</Button></TooltipTrigger>
              <TooltipContent>Additional context</TooltipContent>
            </Tooltip>
          </TooltipProvider>
          <AlertDialog>
            <AlertDialogTrigger asChild><Button type="button" variant="outline">Open confirmation</Button></AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogTitle>Demo confirmation</AlertDialogTitle>
              <AlertDialogDescription>Confirm a local example. No platform data changes.</AlertDialogDescription>
              <div className="flex flex-wrap justify-end gap-2">
                <AlertDialogCancel asChild><Button type="button" variant="outline">Cancel</Button></AlertDialogCancel>
                <AlertDialogAction asChild><Button type="button" onClick={() => setSelection("Confirmation accepted")}>Confirm</Button></AlertDialogAction>
              </div>
            </AlertDialogContent>
          </AlertDialog>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button type="button" variant="outline">Open menu</Button></DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuLabel>Demo actions</DropdownMenuLabel>
              <DropdownMenuItem onSelect={() => setSelection("Example selected")}>Select example</DropdownMenuItem>
              <DropdownMenuCheckboxItem checked={checked} onCheckedChange={setChecked}>Checked option</DropdownMenuCheckboxItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem disabled>Disabled action</DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onSelect={() => setSelection("Removed example")}>Remove example</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <p role="status" className="text-xs text-muted-foreground">Menu result: {selection}; checked: {checked ? "yes" : "no"}</p>
      </CardContent>
    </Card>
  );
}

export function NavigationSamples() {
  const [pages, setPages] = useState([1]);
  const current = pages.at(-1) ?? 1;

  return (
    <Card>
      <CardHeader><CardTitle>Navigation patterns</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <Tabs defaultValue="overview">
          <TabsList aria-label="Demo sections">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="details">Details</TabsTrigger>
            <TabsTrigger value="disabled" disabled>Unavailable</TabsTrigger>
          </TabsList>
          <TabsContent value="overview">Overview example</TabsContent>
          <TabsContent value="details">Details example</TabsContent>
        </Tabs>
        <Accordion type="single" collapsible>
          <AccordionItem value="context">
            <AccordionTrigger>Example context</AccordionTrigger>
            <AccordionContent>Additional navigation information.</AccordionContent>
          </AccordionItem>
          <AccordionItem value="settings">
            <AccordionTrigger>Example settings</AccordionTrigger>
            <AccordionContent>Local preview settings only.</AccordionContent>
          </AccordionItem>
        </Accordion>
        <Breadcrumbs pathname="/command-deck/design/ui-kit" trail={[{ href: "/command-deck", label: "Command Deck" }, { href: "/command-deck/design/ui-kit", label: "DSS UI Kit" }]} />
        <Pagination mode="BOTH" totalPages={15} activePages={pages} canLoadMore={current < 15} onPageChange={(page) => setPages([page])} onLoadMore={() => setPages((previous) => [...previous, Math.min((previous.at(-1) ?? 1) + 1, 15)])} />
        <p role="status" className="text-xs text-muted-foreground">Demo pages: {pages.join(", ")}</p>
      </CardContent>
    </Card>
  );
}
