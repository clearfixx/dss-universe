import * as React from "react";
import { LoaderCircleIcon } from "lucide-react";
import { type VariantProps } from "class-variance-authority";

import { alertVariants, feedbackSlots } from "@dss/design-system";

import { cn } from "@/lib/utils";

/** Choose role="alert" for urgent dynamic messages; static notices need no live role. */
function Alert({ className, variant, ...props }: React.ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  return <div data-slot="alert" data-variant={variant ?? "default"} className={cn(alertVariants({ variant }), className)} {...props} />;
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

export { Spinner, ErrorState, Alert, AlertTitle, AlertDescription, EmptyState, EmptyStateTitle, EmptyStateDescription, Skeleton, LoadingState };
