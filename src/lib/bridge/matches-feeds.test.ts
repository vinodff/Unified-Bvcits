import { afterEach, expect, test, vi } from "vitest";
import { collectDiscovery } from "../opportunities/discover";
import { discoverPublicBoards } from "../opportunities/public-boards";
import { discoverPublicEvents } from "../opportunities/public-events";
import { openAIText } from "../openai";

vi.mock("server-only", () => ({}));
vi.mock("../openai", () => ({ openAIText: vi.fn(), openAIModel: vi.fn() }));
vi.mock("../opportunities/public-boards", () => ({ discoverPublicBoards: vi.fn() }));
vi.mock("../opportunities/public-events", () => ({ discoverPublicEvents: vi.fn() }));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

test("public-only discovery skips both optional providers even when configured", async () => {
  vi.stubEnv("OPENAI_API_KEY", "test-only");
  vi.stubEnv("GEMINI_API_KEY", "test-only");
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Unexpected network request")));
  const batch = { candidates: [], succeeded: 1, failed: 0 };
  vi.mocked(discoverPublicBoards).mockResolvedValue(batch);
  vi.mocked(discoverPublicEvents).mockResolvedValue(batch);
  const result = await collectDiscovery(new Date("2026-12-18T00:00:00Z"), { publicOnly: true });
  expect(result).toMatchObject({ model: null, warnings: [] });
  expect(discoverPublicBoards).toHaveBeenCalledOnce();
  expect(discoverPublicEvents).toHaveBeenCalledOnce();
  expect(openAIText).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
});
