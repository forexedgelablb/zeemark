import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  new URL("../../../supabase/migrations/20261210140000_integrated_media_agency_campaigns.sql", import.meta.url),
  "utf8",
);
const atomicOperations = readFileSync(
  new URL("../../../supabase/migrations/20261210140100_media_campaign_atomic_operations.sql", import.meta.url),
  "utf8",
);
const draftGuard = readFileSync(
  new URL("../../../supabase/migrations/20261210140300_media_campaign_insert_draft_guard.sql", import.meta.url),
  "utf8",
);

describe("ZEEMARK media campaign audit history database guards", () => {
  it("blocks direct inserts into approval and event history tables", () => {
    expect(migration).toMatch(
      /create trigger media_campaign_approvals_insert_guard\s+before insert on public\.media_campaign_approvals/i,
    );
    expect(migration).toMatch(
      /create trigger media_campaign_events_insert_guard\s+before insert on public\.media_campaign_events/i,
    );
    expect(migration).toMatch(
      /current_setting\('zeemark\.media_campaign_audit_write', true\) is distinct from 'allowed'/i,
    );
  });

  it("allows audit rows only from the controlled campaign RPCs", () => {
    expect(atomicOperations.match(
      /set_config\('zeemark\.media_campaign_audit_write', 'allowed', true\)/g,
    )).toHaveLength(2);
  });

  it("bridges the existing Campaign Studio schema without discarding saved briefs", () => {
    expect(migration).toMatch(/add column if not exists locale text not null default 'en'/i);
    expect(migration).toMatch(/add column if not exists tone text not null default 'premium_minimal'/i);
    expect(migration).toMatch(/alter column product_reference drop not null/i);
    expect(migration).toMatch(/alter column creative_direction drop not null/i);
    expect(migration).toContain("check (objective in ('Awareness', 'Engagement', 'Traffic', 'Conversion', 'awareness', 'product_launch', 'traffic', 'sales', 'retention', 'engagement'))");
    expect(migration).toContain("and channels <@ array['Instagram', 'Facebook', 'TikTok', 'ZEEMARK homepage', 'Hot Deals', 'instagram', 'facebook', 'tiktok', 'youtube', 'pinterest', 'homepage']::text[]");
    expect(migration).toContain("'in_production', 'ready_for_review', 'in_review'");
    expect(migration).not.toMatch(/update public\.media_campaigns\s+set objective/i);
    expect(migration).toMatch(/drop policy if exists media_campaigns_staff_select on public\.media_campaigns/i);
    expect(migration).not.toMatch(/drop table public\.media_campaigns/i);
  });
});
