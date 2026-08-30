import { describe, expect, it } from 'vitest';
import { parseJahisDate } from './dateConversion';

describe('parseJahisDate', () => {
  it('parses an 8-digit Western-era date', () => {
    expect(parseJahisDate('20110120')).toBe('2011-01-20');
  });

  it('parses a Showa-era date (S=1926 start)', () => {
    // 例1のバージョンレコードの生年月日サンプル: S330303 は西暦だと 19580303 と表現されている
    expect(parseJahisDate('S330303')).toBe('1958-03-03');
  });

  it('parses a Heisei-era date (H=1989 start)', () => {
    // 調剤年月日レコードの有効レコード出力サンプル: H230120 は西暦だと 20110120
    expect(parseJahisDate('H230120')).toBe('2011-01-20');
  });

  it('parses another Heisei-era date used across the appendix examples', () => {
    // 付録の例1〜3: 2012/07/17 は H240717
    expect(parseJahisDate('H240717')).toBe('2012-07-17');
  });

  it('throws on an unrecognized format', () => {
    expect(() => parseJahisDate('not-a-date')).toThrow();
  });
});
