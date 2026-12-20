/**
 * Shared app building blocks render on the server without runtime errors and
 * keep their real content in the HTML (nothing hidden behind JavaScript).
 */
import { createElement as h } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Users } from "lucide-react";

import { PageHeader, SectionTitle } from "../src/components/app/PageHeader";
import { StatCard, StatGrid } from "../src/components/app/StatCard";
import { EmptyState } from "../src/components/ui-empty/EmptyState";
import { Badge } from "../src/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../src/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../src/components/ui/table";

describe("app UI building blocks", () => {
  it("renders a page header with title, description, back link and actions", () => {
    const html = renderToString(
      h(PageHeader, {
        title: "الموظفون",
        description: "12 موظف",
        icon: Users,
        back: { href: "/employees", label: "← Employees" },
        actions: h("a", { href: "/employees/new", className: "ba-action" }, "New"),
        children: h("span", null, "badge"),
      }),
    );
    expect(html).toContain("<h1");
    expect(html).toContain("الموظفون");
    expect(html).toContain("12 موظف");
    expect(html).toContain('href="/employees"');
    // The arrow from the translation is dropped; the icon draws one.
    expect(html).toContain(">Employees<");
    expect(html).toContain('href="/employees/new"');
    expect(html).toContain("badge");
  });

  it("renders a section title", () => {
    const html = renderToString(h(SectionTitle, { icon: Users, children: "Team" }));
    expect(html).toContain("Team");
  });

  it("renders stat cards with their final values on the server", () => {
    const html = renderToString(
      h(
        StatGrid,
        null,
        h(StatCard, { label: "Present", value: 1250, icon: Users, tone: "success" }),
        h(StatCard, { label: "Payroll", value: "EGP 9,000", hint: "this month", href: "/hr/payroll-runs" }),
        h(StatCard, { label: "Pending", value: 3, highlight: true }),
      ),
    );
    expect(html).toContain("1,250");
    expect(html).toContain("EGP 9,000");
    expect(html).toContain("this month");
    expect(html).toContain('href="/hr/payroll-runs"');
    expect(html).toContain("ba-tile--warning");
  });

  it("renders the empty state with its illustration and text", () => {
    const html = renderToString(h(EmptyState, { title: "No data", description: "Add something", icon: Users }));
    expect(html).toContain("<svg");
    expect(html).toContain("No data");
    expect(html).toContain("Add something");
  });

  it("renders tinted status badges", () => {
    const html = renderToString(h(Badge, { variant: "success" }, "Active"));
    expect(html).toContain("Active");
    expect(html).toContain("bg-emerald-50");
  });

  it("renders tabs with the active panel and indicator", () => {
    const html = renderToString(
      h(
        Tabs,
        { defaultValue: "a" },
        h(TabsList, null, h(TabsTrigger, { value: "a" }, "First"), h(TabsTrigger, { value: "b" }, "Second")),
        h(TabsContent, { value: "a" }, "Panel A"),
        h(TabsContent, { value: "b" }, "Panel B"),
      ),
    );
    expect(html).toContain("First");
    expect(html).toContain("Second");
    expect(html).toContain("Panel A");
    expect(html).toContain('aria-selected="true"');
  });

  it("renders the data table inside its scroll container", () => {
    const html = renderToString(
      h(
        Table,
        null,
        h(TableHeader, null, h(TableRow, null, h(TableHead, null, "Name"))),
        h(TableBody, null, h(TableRow, null, h(TableCell, null, "Mona"))),
      ),
    );
    expect(html).toContain("ba-table-wrap");
    expect(html).toContain("ba-table");
    expect(html).toContain("Mona");
  });
});
