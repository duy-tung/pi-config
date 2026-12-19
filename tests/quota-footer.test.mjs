import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { formatStatus, parseUnifiedHeaders } from "../assets/extensions/claude-usage/lib/quota.ts";
import { unifiedHeaders } from "./search-fixtures.mjs";

const root = process.env.PI_CONFIG_TEST_ROOT;
test("footer hiển thị quota một lần cạnh model và giữ dòng trạng thái khác", { skip: !root }, async (t) => {
  const modules = path.join(root, "runtimes", "current", "node_modules");
  const loader = path.join(modules, "@earendil-works/pi-coding-agent/dist/core/extensions/jiti-loader.js");
  const { createJiti } = await import(pathToFileURL(loader).href);
  const { installFooter } = await createJiti(import.meta.url)
    .import(path.join(modules, "pi-open-tui/extensions/open-tui/footer.ts"));
  const now = Date.UTC(2026, 8, 24, 8);
  const statuses = new Map([
    ["claude-usage", formatStatus(parseUnifiedHeaders(unifiedHeaders(now), now), now)],
    ["jobs", "build active"],
  ]);
  const config = { icons: { mode: "ascii" }, footerSegments: { extensionStatuses: true } };
  const theme = { fg: (_, text) => text };
  const data = { onBranchChange: () => () => {}, getExtensionStatuses: () => statuses };
  let footer;
  const handle = installFooter({
    sessionManager: { getLeafId: () => null, getEntries: () => [], getSessionName: () => undefined },
    ui: { setFooter: (factory) => { footer = factory({}, theme, data); } },
  }, () => ({ git: {} }), () => config, () => ({ model: "Opus", effort: "high" }),
  { setRequestRender() {}, scheduleGitRefresh() {} });
  t.after(() => footer.dispose());

  const lines = footer.render(100);
  assert.match(lines[1], /Opus · high · 77% ↻ 2h10m 59% ↻ 4d3h/u);
  assert.equal(lines.join("\n").match(/77%/gu)?.length, 1);
  assert.ok(lines.slice(2).some(line => line.includes("build active")));
  config.inlineFooter = true;
  assert.match(handle.renderInline(100).bottom.left, /Opus · high · 77%/u);
  assert.doesNotMatch(footer.render(100).join("\n"), /77%/u);
  statuses.delete("claude-usage");
  assert.doesNotMatch(handle.renderInline(100).bottom.left, /77%/u);
});
