import type { Snapshot } from '../protocol';
import { TIERS } from '../sim/tiers';

type Town = NonNullable<Snapshot['town']>;
const count = (n: number) => n.toLocaleString('en-US');

/** Distinguish the authority's minimum population from the landmark cap. */
export function upgradeGoal(t: Town | null | undefined) {
  const tier = TIERS.find((q) => q.name === t?.next?.waiting);
  if (!t || !tier || !tier.town) return null;
  const need = tier.town;
  const gap = Math.max(0, need - t.target);
  const reason =
    t.population >= need
      ? 'The town is big enough. Check the upgrade fee in Port.'
      : t.cap !== null && t.cap < need
        ? 'The town needs another landmark to raise its population limit.'
        : gap > 0
          ? `Work and trade support ${count(t.target)} people. Raise support by ${count(gap)} through jobs and deliveries.`
          : t.homes < need
            ? 'Trade is sufficient. The town will build more homes as demand grows.'
            : 'There are enough jobs, trade and homes. Keep trade steady while people move in.';
  return {
    name: tier.name,
    need,
    gap,
    reason,
    progress: Math.min(1, t.population / need),
    label: `${count(t.population)} / ${count(need)}`,
  };
}
