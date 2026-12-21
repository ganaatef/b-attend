import { Paperclip } from "lucide-react";

/** Link that opens an uploaded document in a new tab (access is checked by the server). */
export function DocumentLink({ id, label }: { id: string; label: string }) {
  return (
    <a
      href={`/api/attachments/${id}`}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
    >
      <Paperclip className="h-3 w-3" />
      {label}
    </a>
  );
}
