import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const campaignSchema = readFileSync(
  new URL("../../../supabase/migrations/20261210140000_integrated_media_agency_campaigns.sql", import.meta.url),
  "utf8",
);
const atomicOperations = readFileSync(
  new URL("../../../supabase/migrations/20261210140100_media_campaign_atomic_operations.sql", import.meta.url),
  "utf8",
);
const taskSchema = readFileSync(
  new URL("../../../supabase/migrations/20261210140200_media_campaign_tasks.sql", import.meta.url),
  "utf8",
);
const draftGuard = readFileSync(
  new URL("../../../supabase/migrations/20261210140300_media_campaign_insert_draft_guard.sql", import.meta.url),
  "utf8",
);

describe("integrated media agency schema bridge", () => {
  it("extends the existing Campaign Studio table and preserves saved brief columns", () => {
    expect(campaignSchema).toMatch(/add column if not exists locale text not null default 'en'/i);
    expect(campaignSchema).toMatch(/add column if not exists tone text not null default 'premium_minimal'/i);
    expect(campaignSchema).toMatch(/alter column product_reference drop not null/i);
    expect(campaignSchema).toMatch(/alter column creative_direction drop not null/i);
    expect(campaignSchema).toContain("check (objective in ('Awareness', 'Engagement', 'Traffic', 'Conversion', 'awareness', 'product_launch', 'traffic', 'sales', 'retention', 'engagement'))");
    expect(campaignSchema).toContain("and channels <@ array['Instagram', 'Facebook', 'TikTok', 'ZEEMARK homepage', 'Hot Deals', 'instagram', 'facebook', 'tiktok', 'youtube', 'pinterest', 'homepage']::text[]");
    expect(campaignSchema).toContain("'in_production', 'ready_for_review', 'in_review'");
    expect(campaignSchema).not.toMatch(/update public\.media_campaigns\s+set objective/i);
    expect(campaignSchema).toMatch(/drop policy if exists media_campaigns_staff_select on public\.media_campaigns/i);
    expect(campaignSchema).toMatch(/drop policy if exists media_campaigns_staff_insert on public\.media_campaigns/i);
    expect(campaignSchema).not.toMatch(/drop table public\.media_campaigns/i);
  });

  it("keeps campaign creation and lifecycle transitions behind staff RPCs", () => {
    expect(atomicOperations).toMatch(/create or replace function public\.staff_create_media_campaign/i);
    expect(atomicOperations).toMatch(/create or replace function public\.staff_transition_media_campaign/i);
    expect(atomicOperations).toMatch(/grant execute on function public\.staff_create_media_campaign/i);
    expect(atomicOperations).toMatch(/grant execute on function public\.staff_transition_media_campaign/i);
  });

  it("prevents direct staff inserts from bypassing the draft-only creation state", () => {
    expect(draftGuard).toMatch(/and status = 'draft'/i);
    expect(draftGuard).toMatch(/and created_by = auth\\.uid\\(\\)/i);
  });

  it("stores AI task outputs privately and blocks review until tasks complete", () => {
    expect(taskSchema).toMatch(/alter table public\.media_campaign_tasks enable row level security/i);
    expect(taskSchema).toMatch(/revoke all on public\.media_campaign_tasks from anon, authenticated/i);
    expect(taskSchema).toMatch(/all AI media tasks must complete before human review/i);
  });
});
