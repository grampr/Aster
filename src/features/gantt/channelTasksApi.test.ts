import { describe, expect, it } from "vitest";
import { AsterApiClient } from "../auth/api";
import type { FetchTransport } from "../auth/transport";

describe("channel tasks REST binding", () => {
  it("uses channel-scoped routes and preserves visibility permissions from the server", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const payload = { title: "Build", start_date: "2026-12-01", end_date: "2026-12-02", status: "TODO" } as const;
    const task = { ...payload, id: "task/id", channel_id: "channel/id", created_by: "user", can_edit: true };
    const transport: FetchTransport = async (input, init) => {
      calls.push({ url: String(input), init });
      if (init?.method === "DELETE") return new Response(null, { status: 204 });
      if (init?.method === "POST") return new Response(JSON.stringify(task), { status: 201 });
      if (init?.method === "PATCH") return new Response(JSON.stringify({ ...task, status: "DONE" }));
      return new Response(JSON.stringify({ tasks: [task], can_create: false }));
    };
    const client = new AsterApiClient("https://aster.example", transport);

    await expect(client.listChannelTasks("channel/id", "auth")).resolves.toEqual({ tasks: [task], can_create: false });
    await expect(client.createChannelTask("channel/id", payload, "auth")).resolves.toEqual(task);
    await expect(client.updateChannelTask("channel/id", "task/id", { status: "DONE" }, "auth")).resolves.toEqual({ ...task, status: "DONE" });
    await expect(client.deleteChannelTask("channel/id", "task/id", "auth")).resolves.toBeUndefined();
    expect(calls.map(({ url, init }) => [init?.method, url, new Headers(init?.headers).get("Authorization")])).toEqual([
      ["GET", "https://aster.example/api/v1/channels/channel%2Fid/tasks", "Bearer auth"],
      ["POST", "https://aster.example/api/v1/channels/channel%2Fid/tasks", "Bearer auth"],
      ["PATCH", "https://aster.example/api/v1/channels/channel%2Fid/tasks/task%2Fid", "Bearer auth"],
      ["DELETE", "https://aster.example/api/v1/channels/channel%2Fid/tasks/task%2Fid", "Bearer auth"],
    ]);
    expect(JSON.parse(String(calls[1].init?.body))).toEqual(payload);
    expect(JSON.parse(String(calls[2].init?.body))).toEqual({ status: "DONE" });
  });
});
