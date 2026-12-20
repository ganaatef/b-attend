/**
 * Re-mounts on navigation between sections, so each page fades and rises in
 * gently (CSS only, skipped for reduced-motion visitors).
 */
export default function TenantTemplate({ children }: { children: React.ReactNode }) {
  return <div className="ba-page-enter">{children}</div>;
}
