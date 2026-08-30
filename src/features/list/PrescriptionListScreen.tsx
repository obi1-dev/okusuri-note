import { Link } from 'react-router-dom';
import { usePrescriptions } from '../../context/PrescriptionsContext';

export function PrescriptionListScreen() {
  const { prescriptions } = usePrescriptions();

  return (
    <div className="p-4">
      <h1 className="text-lg font-bold">服薬記録</h1>
      <div className="flex gap-2 my-2">
        <Link to="/scan">QRスキャン</Link>
        <Link to="/prescriptions/new">手動で追加</Link>
      </div>
      {prescriptions.length === 0 ? (
        <p>まだ記録がありません。</p>
      ) : (
        <ul>
          {prescriptions.map((p) => (
            <li key={p.id}>
              <Link to={`/prescriptions/${p.id}`}>
                {p.dispensedAt} — {p.facilityName ?? '医療機関名なし'}（
                {p.medications.map((m) => m.name).join('、')}）
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
