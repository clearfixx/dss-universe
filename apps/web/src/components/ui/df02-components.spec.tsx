import { fireEvent, render, screen } from "@testing-library/react";
import { createRef, type FormEvent } from "react";
import { describe, expect, it, vi } from "vitest";

import { Breadcrumbs } from "./breadcrumbs";
import { Button } from "./button";
import { Checkbox } from "./choice-fields";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from "./context-menu";
import { DesignScope } from "./design-scope";
import { Alert, Loader } from "./feedback";
import { Field } from "./field";
import { IconButton } from "./icon-button";
import { Input } from "./input";
import { RadioGroup } from "./radio-group";
import { Table, TableBody, TableEmpty } from "./table";
import { Toast } from "./toast";

describe("DF-02 components", () => {
  it("blocks a loading button, announces it and keeps its name", () => {
    const onClick = vi.fn();
    render(<Button loading onClick={onClick}>Save</Button>);
    const button = screen.getByRole("button", { name: "Save" });
    fireEvent.click(button);
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button.querySelector('[data-slot="spinner"]')).not.toBeNull();
    expect(onClick).not.toHaveBeenCalled();
  });

  it("rejects loading together with asChild instead of faking a disabled link", () => {
    // @ts-expect-error -- the combination is not part of the contract
    render(<Button asChild loading><a href="https://example.invalid">Open</a></Button>);
    const link = screen.getByRole("link", { name: "Open" });
    expect(link).not.toHaveAttribute("aria-disabled");
    expect(link).not.toHaveAttribute("aria-busy");
  });

  it("names an icon-only button and replaces its icon while loading", () => {
    render(<IconButton aria-label="Delete" loading><svg data-testid="glyph" /></IconButton>);
    expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled();
    expect(screen.queryByTestId("glyph")).toBeNull();
  });

  it("wires label, hint and error to the control", () => {
    render(<Field label="Name" hint="Hint" error="Too short"><Input /></Field>);
    const input = screen.getByRole("textbox", { name: "Name" });
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Hint Too short");
  });

  it("submits the chosen radio of a named group", () => {
    const onValueChange = vi.fn();
    let sent = "";
    render(
      <form onSubmit={(event: FormEvent<HTMLFormElement>) => { event.preventDefault(); sent = String(new FormData(event.currentTarget).get("plan")); }}>
        <RadioGroup legend="Plan" name="plan" defaultValue="a" onValueChange={onValueChange} options={[{ value: "a", label: "A" }, { value: "b", label: "B" }]} />
        <button type="submit">Send</button>
      </form>,
    );
    expect(screen.getByRole("group", { name: "Plan" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "B" }));
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(onValueChange).toHaveBeenCalledWith("b");
    expect(sent).toBe("b");
  });

  it("sets the indeterminate DOM property and still forwards the ref", () => {
    const ref = createRef<HTMLInputElement>();
    const { rerender } = render(<Checkbox aria-label="All" indeterminate ref={ref} />);
    expect(ref.current?.indeterminate).toBe(true);
    rerender(<Checkbox aria-label="All" indeterminate={false} ref={ref} />);
    expect(ref.current?.indeterminate).toBe(false);
  });

  it("keeps indeterminate through clicks, renders and state changes", () => {
    const box = () => screen.getByRole<HTMLInputElement>("checkbox", { name: "All" });
    const view = (indeterminate: boolean, checked: boolean) => <Checkbox aria-label="All" indeterminate={indeterminate} checked={checked} onChange={() => undefined} />;
    const { rerender } = render(view(true, false));
    // A click that the parent ignores: no render follows.
    fireEvent.click(box());
    expect(box().indeterminate).toBe(true);
    expect(box().checked).toBe(false);
    // The same prop value after another render.
    box().indeterminate = false;
    rerender(view(true, false));
    expect(box().indeterminate).toBe(true);
    // mixed -> checked -> unchecked -> mixed
    rerender(view(false, true));
    expect([box().indeterminate, box().checked]).toEqual([false, true]);
    rerender(view(false, false));
    expect([box().indeterminate, box().checked]).toEqual([false, false]);
    rerender(view(true, false));
    expect(box().indeterminate).toBe(true);
  });

  it("marks the current breadcrumb and links the others", () => {
    render(<Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Here" }]} />);
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("href", "/");
    expect(screen.getByText("Here")).toHaveAttribute("aria-current", "page");
  });

  it("opens a context menu inside the design scope", async () => {
    const onSelect = vi.fn();
    render(<DesignScope revision="kanagawa"><ContextMenu><ContextMenuTrigger>Row</ContextMenuTrigger><ContextMenuContent><ContextMenuItem onSelect={onSelect}>Rename</ContextMenuItem></ContextMenuContent></ContextMenu></DesignScope>);
    fireEvent.contextMenu(screen.getByText("Row"));
    expect(await screen.findByRole("menu")).toHaveAttribute("data-dss-design", "kanagawa");
    fireEvent.click(screen.getByRole("menuitem", { name: "Rename" }));
    expect(onSelect).toHaveBeenCalledOnce();
  });

  it("explains an empty table, a wait and a status without colour", () => {
    const { container } = render(
      <>
        <Table><TableBody><TableEmpty colSpan={2}>No rows</TableEmpty></TableBody></Table>
        <Loader label="Loading" />
        <Alert variant="warning" icon>Careful</Alert>
        <Toast tone="success" dismissLabel="Close" onDismiss={() => undefined}>Saved</Toast>
      </>,
    );
    expect(screen.getByText("No rows")).toHaveAttribute("colspan", "2");
    expect(screen.getAllByRole("status")[0]).toHaveTextContent("Loading");
    expect(container.querySelector('[data-slot="alert"] svg')).toHaveAttribute("aria-hidden", "true");
    expect(container.querySelector('[data-slot="toast"] svg')).toHaveAttribute("aria-hidden", "true");
  });
});
