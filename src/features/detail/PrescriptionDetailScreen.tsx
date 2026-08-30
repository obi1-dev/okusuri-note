import { useNavigate, useParams } from 'react-router-dom';
import { usePrescriptions } from '../../context/PrescriptionsContext';

export function PrescriptionDetailScreen() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { prescriptions, removePrescription } = usePrescriptions();
  const prescription = prescriptions.find((p) => p.id === id);

  if (!prescription) {
    return <p>記録が見つかりません。</p>;
  }

  const handleDelete = async () => {
    await removePrescription(prescription.id);
    navigate('/');
  };

  return (
    <div className="p-4">
      <h1 className="text-lg font-bold">{prescription.dispensedAt}</h1>
      <p>医療機関: {prescription.facilityName ?? '-'}</p>
      {prescription.prescribingDoctorName && <p>医師: {prescription.prescribingDoctorName}</p>}
      <ul>
        {prescription.medications.map((m) => (
          <li key={m.id}>
            {m.name} {m.quantity}
            {m.unit} — {m.usageText ?? '用法不明'} {m.daysOrCount}
          </li>
        ))}
      </ul>
      {prescription.remarks && <p>備考: {prescription.remarks}</p>}
      <button type="button" onClick={handleDelete}>
        削除
      </button>
    </div>
  );
}
