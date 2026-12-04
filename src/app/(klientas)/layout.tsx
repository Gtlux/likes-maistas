import { ClientHeader } from "@/components/layout/client-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { OfflineBanner } from "@/components/pwa/offline-banner";

export default function ClientLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <OfflineBanner />
      <ClientHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
      <SiteFooter />
    </div>
  );
}
