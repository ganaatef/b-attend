"use client";

/**
 * On phones, tables with a handful of columns read badly as a sideways-
 * scrolling grid. This labels every cell with its column header so the CSS in
 * globals.css (`table[data-phone-cards]`) can show each row as a card.
 * Wide tables (more than 6 columns, e.g. the weekly schedule grid) and tables
 * marked data-no-cards keep scrolling sideways.
 */
import { useEffect } from "react";
import { usePathname } from "next/navigation";

const MAX_COLUMNS = 6;

function label(table: HTMLTableElement) {
  if (table.dataset.noCards !== undefined) return;
  const headers = Array.from(table.tHead?.rows[0]?.cells ?? []);
  if (headers.length < 2 || headers.length > MAX_COLUMNS) {
    delete table.dataset.phoneCards;
    return;
  }
  const names = headers.map((cell) => cell.textContent?.trim() ?? "");
  for (const body of Array.from(table.tBodies)) {
    for (const row of Array.from(body.rows)) {
      Array.from(row.cells).forEach((cell, index) => {
        const name = cell.colSpan > 1 ? "" : names[index] ?? "";
        if (cell.dataset.label !== name) cell.dataset.label = name;
      });
    }
  }
  table.dataset.phoneCards = "";
}

export function PhoneTableCards() {
  const pathname = usePathname();
  useEffect(() => {
    const root = document.querySelector("main");
    if (!root) return;
    const run = () => root.querySelectorAll("table").forEach((table) => label(table as HTMLTableElement));
    run();
    const observer = new MutationObserver(() => run());
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [pathname]);
  return null;
}
