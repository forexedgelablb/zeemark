/**
 * Groups persisted media tasks by campaign without mutating the query result.
 * The caller remains responsible for country-scoped database access and RLS.
 */
export function groupMediaTasksByCampaign<T extends { campaign_id: string }>(
  tasks: readonly T[],
): Record<string, T[]> {
  const grouped = new Map<string, T[]>();

  for (const task of tasks) {
    const campaignTasks = grouped.get(task.campaign_id) ?? [];
    campaignTasks.push(task);
    grouped.set(task.campaign_id, campaignTasks);
  }

  return Object.fromEntries(grouped.entries());
}
