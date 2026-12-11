import * as React from "react";

import { tableEmptyCell, tableSlots } from "@dss/design-system";

import { cn } from "@/lib/utils";

/** Native table semantics; callers own sorting, selection and pagination. */
function Table({ className, ...props }: React.ComponentProps<"table">) {
  return (
    <div data-slot="table-container" className={tableSlots.container}>
      <table
        data-slot="table"
        className={cn(tableSlots.table, className)}
        {...props}
      />
    </div>
  );
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return <thead data-slot="table-header" className={cn(tableSlots.header, className)} {...props} />;
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return <tbody data-slot="table-body" className={cn(tableSlots.body, className)} {...props} />;
}

function TableFooter({ className, ...props }: React.ComponentProps<"tfoot">) {
  return <tfoot data-slot="table-footer" className={cn(tableSlots.footer, className)} {...props} />;
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return <tr data-slot="table-row" className={cn(tableSlots.row, className)} {...props} />;
}

function TableHead({ className, scope = "col", ...props }: React.ComponentProps<"th">) {
  return <th data-slot="table-head" scope={scope} className={cn(tableSlots.head, className)} {...props} />;
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return <td data-slot="table-cell" className={cn(tableSlots.cell, className)} {...props} />;
}

function TableCaption({ className, ...props }: React.ComponentProps<"caption">) {
  return <caption data-slot="table-caption" className={cn(tableSlots.caption, className)} {...props} />;
}

/** Empty table: keeps the header and says why there are no rows. */
function TableEmpty({ colSpan, className, ...props }: React.ComponentProps<"td"> & { colSpan: number }) {
  return (
    <tr data-slot="table-empty">
      <td colSpan={colSpan} className={cn(tableEmptyCell, className)} {...props} />
    </tr>
  );
}

export { TableEmpty, Table, TableHeader, TableBody, TableFooter, TableRow, TableHead, TableCell, TableCaption };
