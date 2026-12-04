"use client";

import { useEffect, useState } from "react";

/** Likęs laikas „09:42“. `serverNow` sulygina naršyklės laikrodį su serverio (galiojimą tikrina serveris). */
export function useCountdown(expiresAt: string, serverNow: string, onExpire: () => void) {
  const [offset] = useState(() => Date.parse(serverNow) - Date.now());
  const [left, setLeft] = useState(() => Math.max(0, Date.parse(expiresAt) - Date.parse(serverNow)));
  useEffect(() => {
    const tick = () => {
      const ms = Math.max(0, Date.parse(expiresAt) - (Date.now() + offset));
      setLeft(ms);
      if (ms === 0) onExpire();
      return ms;
    };
    if (tick() === 0) return;
    const id = setInterval(() => {
      if (tick() === 0) clearInterval(id);
    }, 1000);
    return () => clearInterval(id);
  }, [expiresAt, offset, onExpire]);
  const s = Math.ceil(left / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}
