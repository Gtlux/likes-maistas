import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function AuthCard({ title, wide, children }: { title: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <Card className={cn("mx-auto w-full", wide ? "max-w-2xl" : "max-w-md")}>
      <CardHeader>
        <CardTitle>
          <h1 className={cn("text-2xl", !wide && "text-center")}>{title}</h1>
        </CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}
