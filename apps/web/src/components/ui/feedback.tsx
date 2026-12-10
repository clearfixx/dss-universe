import * as React from "react";
import { CircleAlertIcon, CircleCheckIcon, InfoIcon, LoaderCircleIcon, TriangleAlertIcon } from "lucide-react";
import { type VariantProps } from "class-variance-authority";

import { alertVariants, feedbackSlots } from "@dss/design-system";

import { cn } from "@/lib/utils";

const alertIcons = { default: InfoIcon, info: InfoIcon, success: CircleCheckIcon, warning: TriangleAlertIcon, destructive: CircleAlertIcon } as const;

/**
 * Choose role="alert" for urgent dynamic messages; static notices need no live role. `icon` adds a shape that tells the
 * kind apart without colour; the text must still say what happened.
 */
function Alert({ className, variant, icon = false, children, ...props }: React.ComponentProps<"div"> & VariantProps<typeof alertVariants> & { icon?: boolean }) {
  const Icon = alertIcons[(variant ?? "default") as keyof typeof alertIcons];
  return (
    <div data-slot="alert" data-variant={variant ?? "default"} className={cn(alertVariants({ variant }), icon && feedbackSlots.alertWithIcon, className)} {...props}>
      {icon ? <><Icon aria-hidden="true" className={feedbackSlots.alertIcon} /><div className="min-w-0">{children}</div></> : children}
    </div>
  );
}

/** A named wait for a short action or a region whose shape is unknown; use LoadingState with Skeletons otherwise. */
function Loader({ label, className, ...props }: React.ComponentProps<"div"> & { label: string }) {
  return (
    <div data-slot="loader" role="status" className={cn(feedbackSlots.loader, className)} {...props}>
      <Spinner />
      <span>{label}</span>
    </div>
  );
}

function AlertTitle({ className, ...props }: React.ComponentProps<"p">) {
  return <p data-slot="alert-title" className={cn(feedbackSlots.alertTitle, className)} {...props} />;
}

function AlertDescription({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="alert-description" className={cn(feedbackSlots.alertDescription, className)} {...props} />;
}

function EmptyState({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="empty-state" className={cn(feedbackSlots.emptyState, className)} {...props} />;
}

function EmptyStateTitle({ className, ...props }: React.ComponentProps<"p">) {
  return <p data-slot="empty-state-title" className={cn(feedbackSlots.emptyStateTitle, className)} {...props} />;
}

function EmptyStateDescription({ className, ...props }: React.ComponentProps<"p">) {
  return <p data-slot="empty-state-description" className={cn(feedbackSlots.emptyStateDescription, className)} {...props} />;
}

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="skeleton" aria-hidden="true" className={cn(feedbackSlots.skeleton, className)} {...props} />;
}

/** One accessible announcement per loading region, not per skeleton. */
function LoadingState({ className, ...props }: React.ComponentProps<"div"> & { "aria-label": string }) {
  return <div data-slot="loading-state" role="status" aria-busy="true" className={cn(feedbackSlots.loadingState, className)} {...props} />;
}

function Spinner({ className, ...props }: React.ComponentProps<typeof LoaderCircleIcon>) {
  return <LoaderCircleIcon data-slot="spinner" aria-hidden="true" className={cn(feedbackSlots.spinner, className)} {...props} />;
}

function ErrorState({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="error-state" className={cn(feedbackSlots.errorState, className)} {...props} />;
}

export { Loader, Spinner, ErrorState, Alert, AlertTitle, AlertDescription, EmptyState, EmptyStateTitle, EmptyStateDescription, Skeleton, LoadingState };
