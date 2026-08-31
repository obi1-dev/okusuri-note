export interface Medication {
  id: string;
  name: string;
  quantity?: string;
  unit?: string;
  usageText?: string;
  daysOrCount?: string;
  supplementalNotes?: string[];
}

export interface Prescription {
  id: string;
  source: 'qr' | 'manual';
  dispensedAt: string; // YYYY-MM-DD
  facilityName?: string;
  prescribingDoctorName?: string;
  departmentName?: string;
  medications: Medication[];
  remarks?: string;
  createdAt: string; // ISO datetime
}
