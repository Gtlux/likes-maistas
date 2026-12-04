"use client";

import type { ReactNode } from "react";

import { clearOfflineReservations } from "@/lib/offline-store";
import { clearPageCache } from "@/lib/pwa";
import { logoutAction } from "@/server/users/actions";

/** Atsijungiant išvaloma naršyklėje saugoma rezervacijų kopija ir viešų puslapių kopijos (9 etapas). */
export function LogoutForm({ children }: { children: ReactNode }) {
  return (
    <form
      action={logoutAction}
      onSubmit={() => {
        clearOfflineReservations();
        void clearPageCache();
      }}
    >
      {children}
    </form>
  );
}
