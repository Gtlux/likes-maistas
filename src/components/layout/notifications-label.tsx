/** Meniu punktas „Pranešimai (2)“ su neperskaitytų pranešimų ženkleliu (R32, wfk6). */
export function notificationsLabel(label: string, unread: number): React.ReactNode {
  if (unread === 0) return label;
  return (
    <>
      {label}{" "}
      <span
        className="bg-destructive ml-0.5 inline-flex min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-semibold text-white"
        data-testid="unread-badge"
      >
        {unread > 99 ? "99+" : unread}
      </span>
    </>
  );
}
