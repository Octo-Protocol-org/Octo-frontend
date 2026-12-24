// @vitest-environment happy-dom
import { describe, it, expect, vi } from "vitest";
import { buildAuditLogsCsv, exportAuditLogsToCsv, type AuditLogRow } from "./auditExport";

const HEADER = "ID,Action,Actor,Timestamp (ISO),Details";

const row = (over: Partial<AuditLogRow> = {}): AuditLogRow => ({
  id: "log_1",
  action: "login",
  actor: "alice@example.com",
  timestamp: "2026-03-04T05:06:07Z",
  ...over,
});

describe("buildAuditLogsCsv", () => {
  it("writes only the header for an empty export", () => {
    expect(buildAuditLogsCsv([])).toBe(`${HEADER}\r\n`);
  });

  it("maps fields in column order and normalises the timestamp to ISO", () => {
    const csv = buildAuditLogsCsv([row({ timestamp: "2026-03-04T06:06:07+01:00", details: "ok" })]);
    expect(csv).toBe(`${HEADER}\r\nlog_1,login,alice@example.com,2026-03-04T05:06:07.000Z,ok\r\n`);
  });

  it("leaves missing details empty", () => {
    expect(buildAuditLogsCsv([row()]).split("\r\n")[1]).toMatch(/,$/);
  });

  it("keeps an unparseable timestamp instead of throwing", () => {
    expect(buildAuditLogsCsv([row({ timestamp: "not-a-date" })]).split("\r\n")[1]).toContain(",not-a-date,");
  });

  it("quotes commas, quotes and newlines", () => {
    const line = buildAuditLogsCsv([row({ details: 'changed "name", then\nsaved' })]).split("\r\n").slice(1).join("\r\n");
    expect(line).toContain('"changed ""name"", then\nsaved"');
  });

  it("neutralises formula injection in every user-controlled field", () => {
    const csv = buildAuditLogsCsv([
      row({ id: "=1+1", action: "+cmd", actor: "@SUM(A1)", details: '=HYPERLINK("http://evil")' }),
    ]);
    const line = csv.split("\r\n")[1] ?? "";
    expect(line.startsWith("'=1+1,'+cmd,'@SUM(A1),")).toBe(true);
    expect(line).toContain(`"'=HYPERLINK(""http://evil"")"`);
  });
});

describe("exportAuditLogsToCsv", () => {
  it("downloads a UTF-8 CSV under the given filename", async () => {
    const createUrl = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:audit");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    exportAuditLogsToCsv([row()], "export.csv");

    const anchor = click.mock.contexts[0] as HTMLAnchorElement;
    expect(anchor.download).toBe("export.csv");
    const blob = createUrl.mock.calls[0]?.[0] as Blob;
    expect(blob.type).toBe("text/csv;charset=utf-8");
    expect(await blob.text()).toContain(`${HEADER}\r\nlog_1,login,`);
  });

  it("defaults the filename", () => {
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:audit");
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    exportAuditLogsToCsv([]);
    expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe("audit-logs.csv");
  });
});
