import { cva } from "class-variance-authority";

/**
 * Badge and Tag: small status and label chips. Both use the badge radius
 * token. Badge is the status chip with colour variants; Tag is a neutral,
 * optionally removable label. React rendering, `data-variant` and class
 * merging stay in apps/web/src/components/ui/badge.tsx and tag.tsx.
 */
export const badgeVariants = cva(
  "group/badge inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-badge border border-transparent px-2 py-0.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&>svg]:pointer-events-none [&>svg]:size-3!",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground [a]:hover:bg-primary/80",
        secondary:
          "bg-secondary text-secondary-foreground [a]:hover:bg-secondary/80",
        destructive:
          "bg-destructive/10 text-destructive-soft focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:focus-visible:ring-destructive/40 [a]:hover:bg-destructive/20",
        success: "bg-success/10 text-success-soft",
        warning: "bg-warning/10 text-warning-soft",
        info: "bg-brand-cyan/10 text-info-soft",
        outline:
          "border-border text-foreground [a]:hover:bg-muted [a]:hover:text-muted-foreground",
        ghost:
          "hover:bg-muted hover:text-muted-foreground dark:hover:bg-muted/50",
        link: "text-link underline-offset-4 hover:underline",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export const tagVariants = () =>
  "inline-flex max-w-full items-center gap-1 rounded-badge bg-secondary px-2 py-1 text-xs text-secondary-foreground";

export const tagRemoveButton =
  "shrink-0 rounded-sm p-1 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring";
