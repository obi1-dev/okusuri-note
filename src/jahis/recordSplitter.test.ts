import { describe, expect, it } from 'vitest';
import { parseVersionHeader, splitRecords } from './recordSplitter';

const SAMPLE =
  'JAHISTC01\r\n' +
  '1,鈴木 太郎,1,S330303\r\n' +
  '5,H240717\r\n' +
  '11,株式会社 工業会薬局 駅前店,13,4,1234567\r\n' +
  '201,1,ｺﾘｵﾊﾟﾝｶﾌﾟｾﾙ5mg,4,Ｃ,1,\r\n' +
  '301,1,【分２ 朝夕食後服用】,5,日分,1,1,\r\n';

describe('parseVersionHeader', () => {
  it('extracts the two-digit version number from the JAHISTC header', () => {
    expect(parseVersionHeader(SAMPLE)).toBe(1);
  });

  it('returns null when the header is missing or malformed', () => {
    expect(parseVersionHeader('not-a-header\r\n1,x')).toBeNull();
  });
});

describe('splitRecords', () => {
  it('splits every line after the version header into recordNo + fields', () => {
    const records = splitRecords(SAMPLE);

    expect(records).toEqual([
      { recordNo: 1, fields: ['鈴木 太郎', '1', 'S330303'] },
      { recordNo: 5, fields: ['H240717'] },
      { recordNo: 11, fields: ['株式会社 工業会薬局 駅前店', '13', '4', '1234567'] },
      { recordNo: 201, fields: ['1', 'ｺﾘｵﾊﾟﾝｶﾌﾟｾﾙ5mg', '4', 'Ｃ', '1', ''] },
      { recordNo: 301, fields: ['1', '【分２ 朝夕食後服用】', '5', '日分', '1', '1', ''] },
    ]);
  });

  it('ignores a trailing EOF control character if present', () => {
    const withEof = SAMPLE + '\x1a';
    expect(splitRecords(withEof)).toEqual(splitRecords(SAMPLE));
  });
});
