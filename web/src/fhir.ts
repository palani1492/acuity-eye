/**
 * Health-record export: one person's latest check as a FHIR R4 Bundle (type "collection") of Observations.
 * This is an EXPORT for a clinic or family to keep, not an integration: nothing is sent anywhere.
 * Only the first name the family typed is included, no id, no age, no phone, no address.
 *
 * LOINC codes (checked against the LOINC code system on tx.fhir.org, 29 Nov 2026):
 *   98505-1  Visual acuity far uncorrected Right eye
 *   98504-4  Visual acuity far uncorrected Left eye
 *   98503-6  Visual acuity.binocular near uncorrected Eye
 * Our test is a tumbling E on a phone, so we do NOT use the "by ETDRS eye chart" or "by Snellen eye chart" codes
 * (79878-5, 79879-3, 79882-7, 79883-5); the method is said in plain words in `method` instead.
 */
import type { EyeScore, Person } from './store';

const LOINC = 'http://loinc.org';
export const LOINC_FAR = { right: '98505-1', left: '98504-4' } as const;
export const LOINC_NEAR = '98503-6';
const FAR_DISPLAY = { right: 'Visual acuity far uncorrected Right eye', left: 'Visual acuity far uncorrected Left eye' } as const;
const NEAR_DISPLAY = 'Visual acuity.binocular near uncorrected Eye';
const METHOD = 'tumbling E, phone, screening';
const NOTE = 'Screening only, not a diagnosis or prescription. Measured with whatever glasses the person normally wore, so "uncorrected" is the nearest LOINC concept, not a promise. Export, not integration.';

export interface Observation {
  resourceType: 'Observation';
  id: string;
  status: 'preliminary';
  category: { coding: { system: string; code: string }[] }[];
  code: { coding?: { system: string; code: string; display: string }[]; text: string };
  subject: { reference: string };
  effectiveDateTime: string;
  method: { text: string };
  bodySite?: { text: string };
  valueQuantity?: { value: number; unit: string; system: string; code: string };
  valueString?: string;
  component?: { code: { text: string }; valueString: string }[];
  note: { text: string }[];
}

export interface Bundle {
  resourceType: 'Bundle';
  type: 'collection';
  timestamp: string;
  meta: { tag: { system: string; code: string; display: string }[] };
  entry: { fullUrl: string; resource: Observation | { resourceType: 'Patient'; id: string; name: { given: string[] }[] } }[];
}

const r2 = (x: number) => Math.round(x * 100) / 100;

export function fhirBundle(p: Person, opts: { now?: Date; uuid?: () => string } = {}): Bundle {
  const now = opts.now ?? new Date();
  const uuid = opts.uuid ?? (() => crypto.randomUUID());
  const when = p.at && !Number.isNaN(Date.parse(p.at)) ? p.at : now.toISOString();
  const patientId = uuid();
  const entry: Bundle['entry'] = [{ fullUrl: `urn:uuid:${patientId}`, resource: { resourceType: 'Patient', id: patientId, name: [{ given: [p.name.trim().split(/\s+/)[0] || 'Unknown'] }] } }];
  const base = (code: Observation['code'], extra: Partial<Observation>): Observation => {
    const id = uuid();
    return { resourceType: 'Observation', id, status: 'preliminary', category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'exam' }] }], code, subject: { reference: `urn:uuid:${patientId}` }, effectiveDateTime: when, method: { text: METHOD }, note: [{ text: NOTE }], ...extra };
  };
  const push = (o: Observation) => entry.push({ fullUrl: `urn:uuid:${o.id}`, resource: o });
  const eyeText = (s: EyeScore) => s.line ?? 'worse than 6/60';
  for (const eye of ['right', 'left'] as const) {
    const e = p[eye];
    if (!e) continue;
    const side = eye === 'right' ? 'Right eye' : 'Left eye';
    const value = { valueQuantity: { value: r2(e.logmar), unit: 'logMAR', system: 'http://unitsofmeasure.org', code: '{logMAR}' }, component: [{ code: { text: 'Snellen (metres)' }, valueString: eyeText(e) }, { code: { text: 'Test distance (metres)' }, valueString: String(p.distanceMm / 1000) }] };
    push(base({ coding: [{ system: LOINC, code: LOINC_FAR[eye], display: FAR_DISPLAY[eye] }], text: `Distance visual acuity, ${side.toLowerCase()}` }, { bodySite: { text: side }, ...value }));
    if (e.pinhole) {
      push(base({ text: `Distance visual acuity with pinhole, ${side.toLowerCase()}` }, { bodySite: { text: side }, valueQuantity: { value: r2(e.pinhole.logmar), unit: 'logMAR', system: 'http://unitsofmeasure.org', code: '{logMAR}' }, component: [{ code: { text: 'Snellen (metres)' }, valueString: eyeText(e.pinhole) }] }));
    }
  }
  if (p.near) {
    push(base({ coding: [{ system: LOINC, code: LOINC_NEAR, display: NEAR_DISPLAY }], text: 'Near visual acuity at 40 cm, both eyes' }, { valueString: p.near.n ? `N${p.near.n}` : 'worse than N24' }));
  }
  return { resourceType: 'Bundle', type: 'collection', timestamp: now.toISOString(), meta: { tag: [{ system: 'urn:acuity:tags', code: 'export-not-integration', display: 'Export for a clinic or family to read. Not connected to any health record system.' }] }, entry };
}
