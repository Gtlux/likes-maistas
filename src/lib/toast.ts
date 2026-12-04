"use client";

import { toast } from "sonner";

/** Sėkmės pranešimas – trumpam, klaidos – kol uždaroma (PN4). */
export const notify = {
  success: (message: string) => toast.success(message, { duration: 4000 }),
  error: (message: string) => toast.error(message, { duration: Infinity }),
};
