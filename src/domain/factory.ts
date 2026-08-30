import type { Medication, Prescription } from './types';

export function createMedication(input: Omit<Medication, 'id'>): Medication {
  return {
    id: crypto.randomUUID(),
    ...input,
  };
}

export function createPrescription(
  input: Omit<Prescription, 'id' | 'createdAt'>,
): Prescription {
  return {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    ...input,
  };
}
