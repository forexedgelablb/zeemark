import { describe, expect, it } from "vitest";
import { groupMediaTasksByCampaign, type MediaTaskRecord } from "./task-state";

const task = (id: string, campaign_id: string): MediaTaskRecord => ({
  id,
  campaign_id,
  task_key: id,
  role: "creative_director",
  title: id,
  objective: "Create the campaign concept",
  status: "pending",
  output_text: null,
  provider_model: null,
  error_code: null,
  attempt_count: 0,
});

describe("Media Studio task state", () => {
  it("returns an empty map when no task records exist", () => {
    expect(groupMediaTasksByCampaign([])).toEqual({});
  });

  it("groups task records by campaign without dropping or reordering them", () => {
    const rows = [
      task("task-a", "campaign-1"),
      task("task-b", "campaign-2"),
      task("task-c", "campaign-1"),
    ];

    expect(groupMediaTasksByCampaign(rows)).toEqual({
      "campaign-1": [rows[0], rows[2]],
      "campaign-2": [rows[1]],
    });
  });

  it("does not mutate the supplied task records", () => {
    const rows = [task("task-a", "campaign-1")];
    const before = structuredClone(rows);

    groupMediaTasksByCampaign(rows);

    expect(rows).toEqual(before);
  });
});
