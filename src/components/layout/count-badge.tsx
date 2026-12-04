/** Meniu punktas su skaičiaus ženkleliu, pvz. „Pranešimai (2)“ (R32, wfk6) ar nepavykę grąžinimai. */
export function withCountBadge(label: string, count: number): React.ReactNode {
  if (count === 0) return label;
  return (
    <>
      {label}{" "}
      <span
        className="bg-destructive ml-0.5 inline-flex min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-semibold text-white"
        data-testid="count-badge"
      >
        {count > 99 ? "99+" : count}
      </span>
    </>
  );
}
