import {
  doc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from './firebase';
import {
  setArcadeTuning,
  type ArcadeTuningConfig,
  type VehicleTuningOverride,
} from '../game/arcadeStore';

const TUNING_DOC_ID = 'global';

function parseTuningDoc(raw: Record<string, unknown> | undefined): ArcadeTuningConfig {
  const carOverrides: Record<string, VehicleTuningOverride> = {};
  const bikeOverrides: Record<string, VehicleTuningOverride> = {};
  if (raw?.carOverrides && typeof raw.carOverrides === 'object') {
    for (const [id, val] of Object.entries(raw.carOverrides as Record<string, unknown>)) {
      if (val && typeof val === 'object') {
        const o = val as Record<string, unknown>;
        const entry: VehicleTuningOverride = {};
        if (typeof o.price === 'number' && Number.isFinite(o.price)) entry.price = Math.max(0, Math.min(1000000, Math.round(o.price)));
        if (typeof o.topSpeed === 'number' && Number.isFinite(o.topSpeed)) entry.topSpeed = Number(Math.max(10, Math.min(300, o.topSpeed)).toFixed(1));
        if (typeof o.boostSpeed === 'number' && Number.isFinite(o.boostSpeed)) entry.boostSpeed = Number(Math.max(12, Math.min(350, o.boostSpeed)).toFixed(1));
        if (Object.keys(entry).length > 0) carOverrides[id] = entry;
      }
    }
  }
  if (raw?.bikeOverrides && typeof raw.bikeOverrides === 'object') {
    for (const [id, val] of Object.entries(raw.bikeOverrides as Record<string, unknown>)) {
      if (val && typeof val === 'object') {
        const o = val as Record<string, unknown>;
        const entry: VehicleTuningOverride = {};
        if (typeof o.price === 'number' && Number.isFinite(o.price)) entry.price = Math.max(0, Math.min(1000000, Math.round(o.price)));
        if (typeof o.topSpeed === 'number' && Number.isFinite(o.topSpeed)) entry.topSpeed = Number(Math.max(10, Math.min(300, o.topSpeed)).toFixed(1));
        if (typeof o.boostSpeed === 'number' && Number.isFinite(o.boostSpeed)) entry.boostSpeed = Number(Math.max(12, Math.min(350, o.boostSpeed)).toFixed(1));
        if (Object.keys(entry).length > 0) bikeOverrides[id] = entry;
      }
    }
  }
  return { carOverrides, bikeOverrides };
}

export function subscribeArcadeTuning(
  onChange?: (cfg: ArcadeTuningConfig) => void,
): Unsubscribe {
  const ref = doc(db, 'arcadeTuning', TUNING_DOC_ID);
  return onSnapshot(
    ref,
    (snap) => {
      const cfg = snap.exists()
        ? parseTuningDoc(snap.data() as Record<string, unknown>)
        : { carOverrides: {}, bikeOverrides: {} };
      setArcadeTuning(cfg);
      onChange?.(cfg);
    },
    (err) => {
      console.warn('Arcade tuning sync skipped:', err);
    },
  );
}

export async function saveVehicleTuningOverrideInFirestore(params: {
  kind: 'car' | 'bike';
  vehicleId: string;
  override: VehicleTuningOverride | null;
}): Promise<{ ok: true; config: ArcadeTuningConfig } | { ok: false; error: string }> {
  const vehicleId = params.vehicleId.trim();
  if (!vehicleId || !/^[a-zA-Z0-9_-]{1,64}$/.test(vehicleId)) {
    return { ok: false, error: 'Invalid vehicle ID.' };
  }

  let cleanOverride: VehicleTuningOverride | null = null;
  if (params.override) {
    const out: VehicleTuningOverride = {};
    if (params.override.price !== undefined && Number.isFinite(params.override.price)) {
      out.price = Math.max(0, Math.min(1000000, Math.round(params.override.price)));
    }
    if (params.override.topSpeed !== undefined && Number.isFinite(params.override.topSpeed)) {
      out.topSpeed = Number(Math.max(10, Math.min(300, params.override.topSpeed)).toFixed(1));
    }
    if (params.override.boostSpeed !== undefined && Number.isFinite(params.override.boostSpeed)) {
      out.boostSpeed = Number(Math.max(12, Math.min(350, params.override.boostSpeed)).toFixed(1));
    }
    if (Object.keys(out).length > 0) cleanOverride = out;
  }

  const ref = doc(db, 'arcadeTuning', TUNING_DOC_ID);
  try {
    const nextCfg = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const current = snap.exists()
        ? parseTuningDoc(snap.data() as Record<string, unknown>)
        : { carOverrides: {}, bikeOverrides: {} };

      const targetMap = params.kind === 'car'
        ? { ...current.carOverrides }
        : { ...current.bikeOverrides };

      if (cleanOverride) {
        targetMap[vehicleId] = cleanOverride;
      } else {
        delete targetMap[vehicleId];
      }

      const next: ArcadeTuningConfig = params.kind === 'car'
        ? { carOverrides: targetMap, bikeOverrides: current.bikeOverrides }
        : { carOverrides: current.carOverrides, bikeOverrides: targetMap };

      if (!snap.exists()) {
        tx.set(ref, {
          carOverrides: next.carOverrides,
          bikeOverrides: next.bikeOverrides,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(ref, {
          carOverrides: next.carOverrides,
          bikeOverrides: next.bikeOverrides,
          updatedAt: serverTimestamp(),
        });
      }
      return next;
    });
    setArcadeTuning(nextCfg);
    return { ok: true, config: nextCfg };
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'permission-denied') {
      return { ok: false, error: 'Only verified Admin accounts can edit car/bike price & speed.' };
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to save vehicle tuning.',
    };
  }
}
