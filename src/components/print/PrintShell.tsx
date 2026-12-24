import { PrintButton } from "./PrintButton";

/** A clean A4 page for printing or saving as PDF. */
export function PrintShell({
  locale, companyName, title, subtitle, printLabel, printHint, children, landscape = false,
}: {
  locale: string; companyName: string; title: string; subtitle?: string; printLabel: string; printHint: string;
  children: React.ReactNode; landscape?: boolean;
}) {
  return (
    <div dir={locale === "ar" ? "rtl" : "ltr"} lang={locale} className="min-h-screen bg-white text-[13px] text-neutral-900">
      <style>{`@page { size: A4 ${landscape ? "landscape" : "portrait"}; margin: 12mm; } @media print { html, body { background: #fff !important; } }`}</style>
      <div className="mx-auto max-w-[900px] p-6 print:max-w-none print:p-0">
        <PrintButton label={printLabel} hint={printHint} />
        <header className="mb-5 flex items-start justify-between gap-4 border-b-2 border-[#0B2545] pb-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">{companyName}</p>
            <h1 className="mt-1 text-xl font-bold text-[#0B2545]">{title}</h1>
            {subtitle && <p className="mt-0.5 text-sm text-neutral-600">{subtitle}</p>}
          </div>
          <p className="text-sm font-bold text-[#0B2545]">TeamLano</p>
        </header>
        {children}
      </div>
    </div>
  );
}

/** Label / value rows, two columns. */
export function PrintRows({ rows }: { rows: Array<[string, React.ReactNode] | null | false> }) {
  return (
    <table className="w-full border-collapse">
      <tbody>
        {rows.filter(Boolean).map((r) => {
          const [label, value] = r as [string, React.ReactNode];
          return (
            <tr key={label} className="border-b border-neutral-200">
              <td className="py-1.5 pe-4 text-neutral-600">{label}</td>
              <td className="py-1.5 text-end font-medium tabular-nums">{value}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
