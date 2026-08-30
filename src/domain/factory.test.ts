import { describe, expect, it } from 'vitest';
import { createMedication, createPrescription } from './factory';

describe('createMedication', () => {
  it('assigns a unique id to each medication', () => {
    const a = createMedication({ name: 'ノルバスク錠' });
    const b = createMedication({ name: 'ノルバスク錠' });

    expect(a.id).not.toBe(b.id);
    expect(a.name).toBe('ノルバスク錠');
  });
});

describe('createPrescription', () => {
  it('assigns an id and a createdAt timestamp', () => {
    const prescription = createPrescription({
      source: 'manual',
      dispensedAt: '2026-08-30',
      medications: [],
    });

    expect(prescription.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(() => new Date(prescription.createdAt).toISOString()).not.toThrow();
    expect(prescription.source).toBe('manual');
  });
});
