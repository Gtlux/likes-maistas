import { Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Paieškos laukas administratoriaus sąrašams (GET forma, veikia ir be JavaScript). */
export function AdminSearchForm({
  action,
  query,
  label,
  button,
  hidden = {},
}: {
  action: string;
  query: string;
  label: string;
  button: string;
  hidden?: Record<string, string>;
}) {
  return (
    <form role="search" action={action} className="flex w-full max-w-xl gap-2">
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <div className="relative flex-1">
        <Search className="text-muted-foreground absolute top-2.5 left-2.5 size-4" aria-hidden />
        <Input name="q" type="search" defaultValue={query} placeholder={label} aria-label={label} className="pl-8" />
      </div>
      <Button type="submit" variant="outline">
        {button}
      </Button>
    </form>
  );
}
