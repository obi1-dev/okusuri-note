import type { Medication, Prescription } from '../domain/types';
import { createMedication, createPrescription } from '../domain/factory';
import { splitRecords, parseVersionHeader } from './recordSplitter';
import { parseJahisDate } from './dateConversion';

export class JahisParseError extends Error {}

interface WorkingMedication extends Medication {
  __rp: number;
}

export function parseJahisText(rawText: string): Prescription {
  const version = parseVersionHeader(rawText);
  if (version === null) {
    throw new JahisParseError('バージョンヘッダーが見つかりません。JAHIS形式のQRコードではありません。');
  }

  const records = splitRecords(rawText);

  let dispensedAt: string | undefined;
  let facilityName: string | undefined;
  let facilityPriority = 0; // 0=未設定, 1=調剤(11)由来, 2=処方(51)由来
  let prescribingDoctorName: string | undefined;
  let departmentName: string | undefined;
  let doctorSet = false;
  const remarks: string[] = [];
  const medications: WorkingMedication[] = [];
  let currentMedication: WorkingMedication | null = null;

  for (const { recordNo, fields } of records) {
    switch (recordNo) {
      case 5:
        dispensedAt = parseJahisDate(fields[0]);
        break;

      case 11:
        if (facilityPriority < 1) {
          facilityName = fields[0];
          facilityPriority = 1;
        }
        break;

      case 51:
        facilityName = fields[0];
        facilityPriority = 2;
        break;

      case 55:
        if (!doctorSet) {
          prescribingDoctorName = fields[0];
          departmentName = fields[1] || undefined;
          doctorSet = true;
        }
        break;

      case 201: {
        const rp = Number(fields[0]);
        const medication: WorkingMedication = {
          ...createMedication({
            name: fields[1],
            quantity: fields[2],
            unit: fields[3],
          }),
          __rp: rp,
        };
        medications.push(medication);
        currentMedication = medication;
        break;
      }

      // 薬品補足レコードは直前の薬品レコード（201）を指す位置依存の情報
      case 281: {
        const rp = Number(fields[0]);
        const note = fields[1];
        const target =
          currentMedication && currentMedication.__rp === rp
            ? currentMedication
            : [...medications].reverse().find((m) => m.__rp === rp);
        if (target && note) {
          target.supplementalNotes = [...(target.supplementalNotes ?? []), note];
        }
        break;
      }

      // 用法レコードは同一RP番号の全ての薬品に適用される
      case 301: {
        const rp = Number(fields[0]);
        const usageText = fields[1] || undefined;
        const count = fields[2];
        const unit = fields[3];
        const daysOrCount = count && unit ? `${count}${unit}` : undefined;
        for (const m of medications) {
          if (m.__rp === rp) {
            m.usageText = usageText;
            m.daysOrCount = daysOrCount;
          }
        }
        break;
      }

      // 用法補足レコードも同一RP番号の全ての薬品に適用される
      case 311: {
        const rp = Number(fields[0]);
        const note = fields[1];
        if (!note) break;
        for (const m of medications) {
          if (m.__rp === rp) {
            m.supplementalNotes = [...(m.supplementalNotes ?? []), note];
          }
        }
        break;
      }

      case 501:
        if (fields[0]) remarks.push(fields[0]);
        break;

      default:
        break; // レコード 1, 15 やその他未知のレコードは Phase 1 では無視する
    }
  }

  if (!dispensedAt || medications.length === 0) {
    throw new JahisParseError(
      '必須レコード（調剤年月日または薬品情報）が読み取れませんでした。サポート外のQRコードです。',
    );
  }

  return createPrescription({
    source: 'qr',
    dispensedAt,
    facilityName,
    prescribingDoctorName,
    departmentName,
    medications: medications.map(({ __rp, ...medication }) => medication),
    remarks: remarks.length > 0 ? remarks.join('\n') : undefined,
  });
}
