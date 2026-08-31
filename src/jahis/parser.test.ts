import { describe, expect, it } from 'vitest';
import { JahisParseError, parseJahisText } from './parser';

// 付録１ 例１：薬局で出力（内服薬のみの場合）
const EXAMPLE_1 =
  'JAHISTC01\r\n' +
  '1,鈴木 太郎,1,S330303\r\n' +
  '5,H240717\r\n' +
  '11,株式会社 工業会薬局 駅前店,13,4,1234567\r\n' +
  '51,医療法人 工業会病院,13,1,1234567\r\n' +
  '201,1,ｺﾘｵﾊﾟﾝｶﾌﾟｾﾙ5mg,4,Ｃ,1,\r\n' +
  '201,1,ﾌｪﾛﾍﾞﾘﾝ配合錠,4,錠,1,\r\n' +
  '301,1,【分２ 朝夕食後服用】,5,日分,1,1,\r\n' +
  '201,2,ｱﾄﾞｿﾙﾋﾞﾝ原末,1.5,g,1,\r\n' +
  '201,2,ﾀﾝﾅﾙﾋﾞﾝ「ﾋｼﾔﾏ」,1.5,g,1,\r\n' +
  '201,2,ﾚﾍﾞﾆﾝ散,2,g,1,\r\n' +
  '301,2,【分３ 毎食後服用】,5,日分,1,1,\r\n';

// 付録１ 例３：薬局で出力（医師情報および薬品補足情報、用法補足情報を含む場合）
const EXAMPLE_3 =
  'JAHISTC01\r\n' +
  '1,鈴木 太郎,1,19580303\r\n' +
  '5,H240717\r\n' +
  '11,株式会社 工業会薬局 駅前店,13,4,1234567\r\n' +
  '15,薬剤師 太郎\r\n' +
  '51,医療法人 工業会病院,13,1,1234567\r\n' +
  '55,工業会 次郎,\r\n' +
  '201,1,ｺﾘｵﾊﾟﾝｶﾌﾟｾﾙ5mg,6,Ｃ,2,620004992\r\n' +
  '281,1,朝：３Ｃ、昼：２Ｃ、夕：１Ｃ\r\n' +
  '201,1,ﾌｪﾛﾍﾞﾘﾝ配合錠,6,錠,2,620425801\r\n' +
  '281,1,朝：１錠、昼：３錠、夕：２錠\r\n' +
  '301,1,【分３ 毎食後服用】,5,日分,1,1,\r\n' +
  '311,1,一包化\r\n' +
  '201,2,ｱﾄﾞｿﾙﾋﾞﾝ原末,1.5,g,2,620008284\r\n' +
  '201,2,ﾀﾝﾅﾙﾋﾞﾝ「ﾋｼﾔﾏ」,1.5,g,2,612370121\r\n' +
  '201,2,ﾚﾍﾞﾆﾝ散,2,g,2,620007148\r\n' +
  '301,2,【分３ 毎食後服用】,5,日分,1,1,\r\n' +
  '201,3,ｲｿｼﾞﾝｶﾞｰｸﾞﾙ液7%,60,ml,2,620008969\r\n' +
  '301,3,【１日３～４回 うがい】,1,調剤,5,1,\r\n' +
  '201,4,ﾍﾟﾝﾌｨﾙ40R注 300単位,2,筒,2,620008935\r\n' +
  '301,4,【１日２回 朝14単位 夕6単位】,1,調剤,4,1,\r\n' +
  '201,5,ﾍﾟﾝﾆｰﾄﾞﾙ,60,本,1,\r\n' +
  '301,5,,1,調剤,9,1,\r\n' +
  '201,6,容器,1,個,1,\r\n' +
  '301,6,,1,調剤,10,1,\r\n' +
  '501, 正しい飲み方は薬袋等をご覧下さい。\r\n';

describe('parseJahisText — example 1 (pharmacy, oral medication only)', () => {
  it('parses facility, date, and two RP groups of medications', () => {
    const prescription = parseJahisText(EXAMPLE_1);

    expect(prescription.source).toBe('qr');
    expect(prescription.dispensedAt).toBe('2012-07-17');
    expect(prescription.facilityName).toBe('医療法人 工業会病院'); // 処方(51)を調剤(11)より優先
    expect(prescription.medications).toHaveLength(5);

    const [drug1, drug2, drug3] = prescription.medications;
    expect(drug1).toMatchObject({
      name: 'ｺﾘｵﾊﾟﾝｶﾌﾟｾﾙ5mg',
      quantity: '4',
      unit: 'Ｃ',
      usageText: '【分２ 朝夕食後服用】',
      daysOrCount: '5日分',
    });
    expect(drug2).toMatchObject({
      name: 'ﾌｪﾛﾍﾞﾘﾝ配合錠',
      usageText: '【分２ 朝夕食後服用】',
      daysOrCount: '5日分',
    });
    expect(drug3).toMatchObject({
      name: 'ｱﾄﾞｿﾙﾋﾞﾝ原末',
      quantity: '1.5',
      unit: 'g',
      usageText: '【分３ 毎食後服用】',
      daysOrCount: '5日分',
    });
  });
});

describe('parseJahisText — example 3 (doctor info, supplemental notes, remarks)', () => {
  it('attaches drug-level supplements positionally and usage-level supplements by RP number', () => {
    const prescription = parseJahisText(EXAMPLE_3);

    expect(prescription.prescribingDoctorName).toBe('工業会 次郎');
    // RP1に2剤、RP2に3剤、RP3〜6に各1剤 = 合計9件（201レコードごとに1件、RP番号でまとめない）
    expect(prescription.medications).toHaveLength(9);

    const [drug1, drug2] = prescription.medications;
    // 281（薬品補足）は直前の201に位置的に紐付く: drug1には1つ目の281のみ
    // 311（用法補足）は301と同じくRP番号で全薬品にブロードキャストされる: RP1の両剤に「一包化」が付く
    expect(drug1.supplementalNotes).toEqual(['朝：３Ｃ、昼：２Ｃ、夕：１Ｃ', '一包化']);
    expect(drug2.supplementalNotes).toEqual(['朝：１錠、昼：３錠、夕：２錠', '一包化']);
  });

  it('leaves usageText undefined when the 301 record has an empty usage name', () => {
    const prescription = parseJahisText(EXAMPLE_3);

    // 出現順: 0,1=RP1(2剤) 2,3,4=RP2(3剤) 5=RP3 6=RP4 7=RP5(ﾍﾟﾝﾆｰﾄﾞﾙ) 8=RP6
    const drug5 = prescription.medications[7]; // ﾍﾟﾝﾆｰﾄﾞﾙ, RP5, empty usage name
    expect(drug5.name).toBe('ﾍﾟﾝﾆｰﾄﾞﾙ');
    expect(drug5.usageText).toBeUndefined();
    expect(drug5.daysOrCount).toBe('1調剤');
  });

  it('collects remark records into the remarks field', () => {
    const prescription = parseJahisText(EXAMPLE_3);
    expect(prescription.remarks).toBe(' 正しい飲み方は薬袋等をご覧下さい。');
  });
});

describe('parseJahisText — error handling', () => {
  it('throws JahisParseError when the version header is missing', () => {
    expect(() => parseJahisText('not-jahis-data\r\n1,foo')).toThrow(JahisParseError);
  });

  it('throws JahisParseError when there are no medications', () => {
    expect(() => parseJahisText('JAHISTC01\r\n5,H240717\r\n')).toThrow(JahisParseError);
  });
});
