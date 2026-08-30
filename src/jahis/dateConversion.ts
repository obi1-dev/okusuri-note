const ERA_START_YEAR: Record<string, number> = {
  M: 1868, // 明治
  T: 1912, // 大正
  S: 1926, // 昭和
  H: 1989, // 平成
  R: 2019, // 令和
};

export function parseJahisDate(raw: string): string {
  if (/^\d{8}$/.test(raw)) {
    const year = raw.slice(0, 4);
    const month = raw.slice(4, 6);
    const day = raw.slice(6, 8);
    return `${year}-${month}-${day}`;
  }

  const match = /^([MTSHR])(\d{2})(\d{2})(\d{2})$/.exec(raw);
  if (!match) {
    throw new Error(`不正な日付形式です: ${raw}`);
  }
  const [, era, yy, month, day] = match;
  const year = ERA_START_YEAR[era] + Number(yy) - 1;
  return `${year}-${month}-${day}`;
}
