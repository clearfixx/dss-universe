/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/features/command-deck/user-gamification-panel.tsx
 *
 * 🎯 Purpose:
 * Command Deck › account gamification, read-only: level, community points,
 * reputation, titles and achievements (including revoked ones).
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

export type GamificationView = Readonly<{
  level: number;
  communityPoints: number;
  reputation: number;
  titles: readonly Readonly<{
    grantId: string;
    name: string;
    color: string;
    badge: string;
    grantedLabel: string;
    selected: boolean;
  }>[];
  achievements: readonly Readonly<{
    awardId: string;
    name: string;
    kind: string;
    reason: string;
    awardedLabel: string;
    revoked: boolean;
  }>[];
}>;

const KIND_LABELS: Record<string, string> = {
  RULE: "За правилом",
  MANUAL: "Вручну",
};

export function UserGamificationPanel({ data }: { data: GamificationView }) {
  return (
    <div className="space-y-4 rounded-card border border-border bg-card p-4 text-sm">
      <h2 className="font-semibold">Гемифікація</h2>
      <dl className="grid grid-cols-3 gap-4">
        <div>
          <dt className="text-muted-foreground">Рівень</dt>
          <dd className="text-xl font-semibold">{data.level}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Очки спільноти</dt>
          <dd className="text-xl font-semibold">{data.communityPoints}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Репутація</dt>
          <dd className="text-xl font-semibold">{data.reputation}</dd>
        </div>
      </dl>

      <div className="space-y-2">
        <h3 className="font-medium">Титули</h3>
        {data.titles.length === 0 ? (
          <p className="text-muted-foreground">Титулів немає.</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {data.titles.map((title) => (
              <li
                key={title.grantId}
                className="rounded-md border border-border px-2 py-1"
                style={{ color: title.color }}
              >
                {title.badge} {title.name}
                {title.selected ? " · обрано" : ""}
                <span className="ml-2 text-xs text-muted-foreground">
                  видано {title.grantedLabel}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="space-y-2">
        <h3 className="font-medium">Нагороди</h3>
        {data.achievements.length === 0 ? (
          <p className="text-muted-foreground">Нагород немає.</p>
        ) : (
          <ul className="space-y-2">
            {data.achievements.map((award) => (
              <li
                key={award.awardId}
                className={`rounded-md border border-border p-2 ${
                  award.revoked ? "opacity-60" : ""
                }`}
              >
                <div className="font-medium">
                  {award.name}
                  {award.revoked ? (
                    <span className="ml-2 text-xs text-rose-300">відкликано</span>
                  ) : null}
                </div>
                <div className="text-xs text-muted-foreground">
                  {KIND_LABELS[award.kind] ?? award.kind} · {award.awardedLabel}
                </div>
                <div className="text-xs">{award.reason}</div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
