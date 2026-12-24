import { buildCsv, downloadCsv, type CsvColumn } from "./csv";

export interface AuditLogRow {
  id: string;
  action: string;
  actor: string;
  timestamp: string;
  details?: string;
}

/** Normalise to ISO; an unparseable timestamp is kept verbatim instead of throwing mid-export. */
function toIsoTimestamp(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toISOString();
}

// Every cell goes through escapeCsvCell, so user-controlled fields cannot inject spreadsheet formulas.
export const AUDIT_LOG_CSV_COLUMNS: CsvColumn<AuditLogRow>[] = [
  { header: "ID", value: (r) => r.id },
  { header: "Action", value: (r) => r.action },
  { header: "Actor", value: (r) => r.actor },
  { header: "Timestamp (ISO)", value: (r) => toIsoTimestamp(r.timestamp) },
  { header: "Details", value: (r) => r.details },
];

export function buildAuditLogsCsv(rows: AuditLogRow[]): string {
  return buildCsv(rows, AUDIT_LOG_CSV_COLUMNS);
}

export function exportAuditLogsToCsv(rows: AuditLogRow[], filename = "audit-logs.csv"): void {
  downloadCsv(filename, buildAuditLogsCsv(rows));
}
