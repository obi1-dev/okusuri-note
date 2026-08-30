import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { createMedication, createPrescription } from '../../domain/factory';
import { usePrescriptions } from '../../context/PrescriptionsContext';

interface MedicationDraft {
  name: string;
  quantity: string;
  unit: string;
  usageText: string;
}

const EMPTY_MEDICATION: MedicationDraft = { name: '', quantity: '', unit: '', usageText: '' };

export function ManualEntryForm() {
  const { addPrescription } = usePrescriptions();
  const navigate = useNavigate();
  const [dispensedAt, setDispensedAt] = useState('');
  const [facilityName, setFacilityName] = useState('');
  const [medications, setMedications] = useState<MedicationDraft[]>([{ ...EMPTY_MEDICATION }]);

  const updateMedication = (index: number, field: keyof MedicationDraft, value: string) => {
    setMedications((prev) => prev.map((m, i) => (i === index ? { ...m, [field]: value } : m)));
  };

  const addMedicationRow = () => {
    setMedications((prev) => [...prev, { ...EMPTY_MEDICATION }]);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const prescription = createPrescription({
      source: 'manual',
      dispensedAt,
      facilityName: facilityName || undefined,
      medications: medications
        .filter((m) => m.name.trim().length > 0)
        .map((m) =>
          createMedication({
            name: m.name,
            quantity: m.quantity || undefined,
            unit: m.unit || undefined,
            usageText: m.usageText || undefined,
          }),
        ),
    });
    await addPrescription(prescription);
    navigate('/');
  };

  return (
    <form onSubmit={handleSubmit} className="p-4 flex flex-col gap-2">
      <label>
        調剤日
        <input
          type="date"
          aria-label="調剤日"
          value={dispensedAt}
          onChange={(e) => setDispensedAt(e.target.value)}
          required
        />
      </label>
      <label>
        医療機関・薬局名
        <input
          aria-label="医療機関・薬局名"
          value={facilityName}
          onChange={(e) => setFacilityName(e.target.value)}
        />
      </label>
      {medications.map((m, i) => (
        <fieldset key={i}>
          <legend>薬品 {i + 1}</legend>
          <input
            aria-label={`薬品名${i + 1}`}
            value={m.name}
            onChange={(e) => updateMedication(i, 'name', e.target.value)}
          />
          <input
            aria-label={`用量${i + 1}`}
            value={m.quantity}
            onChange={(e) => updateMedication(i, 'quantity', e.target.value)}
          />
          <input
            aria-label={`単位${i + 1}`}
            value={m.unit}
            onChange={(e) => updateMedication(i, 'unit', e.target.value)}
          />
          <input
            aria-label={`用法${i + 1}`}
            value={m.usageText}
            onChange={(e) => updateMedication(i, 'usageText', e.target.value)}
          />
        </fieldset>
      ))}
      <button type="button" onClick={addMedicationRow}>
        薬品を追加
      </button>
      <button type="submit">保存</button>
    </form>
  );
}
