export interface JahisRecord {
  recordNo: number;
  fields: string[];
}

const VERSION_HEADER_PATTERN = /^JAHISTC(\d{2})$/;

export function parseVersionHeader(rawText: string): number | null {
  const firstLine = rawText.split(/\r\n/)[0]?.trim() ?? '';
  const match = VERSION_HEADER_PATTERN.exec(firstLine);
  return match ? Number(match[1]) : null;
}

export function splitRecords(rawText: string): JahisRecord[] {
  const cleaned = rawText.replace(/\x1a+$/, '');
  const lines = cleaned.split(/\r\n/).slice(1);
  const records: JahisRecord[] = [];

  for (const line of lines) {
    if (line.length === 0) continue;
    const [recordNoText, ...fields] = line.split(',');
    const recordNo = Number(recordNoText);
    if (Number.isNaN(recordNo)) continue;
    records.push({ recordNo, fields });
  }

  return records;
}
