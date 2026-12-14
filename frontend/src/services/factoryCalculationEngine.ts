import type {
  EmissionFactor,
  EmissionScope,
  FactoryBillCategory,
  FactoryEmissionCalculation,
  FactoryFacility,
  MeasurementQuality,
  SensorType,
} from '../types/domain';
import { round2 } from './calculationEngine';

export interface NormalizedQuantityResult {
  normalizedQuantity: number;
  normalizedUnit: string;
  conversionNote: string;
}

export function mapSensorTypeToBillCategory(sensorType: SensorType | string): FactoryBillCategory {
  const s = sensorType.toLowerCase();
  if (s.includes('fuel') || s.includes('diesel')) return 'Diesel';
  if (s.includes('gas')) return 'Natural Gas';
  if (s.includes('water')) return 'Water';
  if (s.includes('petrol')) return 'Petrol';
  if (s.includes('lpg')) return 'LPG';
  return 'Electricity';
}

export function determineEmissionScope(category: FactoryBillCategory): EmissionScope {
  if (category === 'Electricity') return 'Scope 2';
  if (category === 'Water') return 'Scope 3';
  return 'Scope 1';
}

export function normalizeEnergyQuantity(
  rawValue: number,
  rawUnit: string,
  category: FactoryBillCategory,
  preferredTargetUnit?: string
): NormalizedQuantityResult {
  const unit = (rawUnit || '').trim();
  const u = unit.toLowerCase();

  if (category === 'Electricity') {
    if (u === 'mwh') {
      return {
        normalizedQuantity: Number((rawValue * 1000).toFixed(4)),
        normalizedUnit: 'kWh',
        conversionNote: `${rawValue} MWh × 1,000 = ${(rawValue * 1000).toFixed(2)} kWh`,
      };
    }
    if (u === 'wh') {
      return {
        normalizedQuantity: Number((rawValue * 0.001).toFixed(4)),
        normalizedUnit: 'kWh',
        conversionNote: `${rawValue} Wh × 0.001 = ${(rawValue * 0.001).toFixed(4)} kWh`,
      };
    }
    return {
      normalizedQuantity: Number(rawValue.toFixed(4)),
      normalizedUnit: 'kWh',
      conversionNote: `${rawValue} kWh`,
    };
  }

  if (category === 'Diesel' || category === 'Petrol') {
    if (u === 'kl' || u === 'kiloliter' || u === 'kilolitre' || u === 'm3') {
      return {
        normalizedQuantity: Number((rawValue * 1000).toFixed(4)),
        normalizedUnit: 'L',
        conversionNote: `${rawValue} ${unit} × 1,000 = ${(rawValue * 1000).toFixed(2)} L`,
      };
    }
    if (u === 'gal' || u === 'gallon' || u === 'gallons') {
      return {
        normalizedQuantity: Number((rawValue * 3.78541).toFixed(4)),
        normalizedUnit: 'L',
        conversionNote: `${rawValue} gal × 3.78541 = ${(rawValue * 3.78541).toFixed(2)} L`,
      };
    }
    return {
      normalizedQuantity: Number(rawValue.toFixed(4)),
      normalizedUnit: 'L',
      conversionNote: `${rawValue} L`,
    };
  }

  if (category === 'Natural Gas') {
    if (u === 'ft3' || u === 'cuft' || u === 'cu ft' || u === 'scf') {
      return {
        normalizedQuantity: Number((rawValue * 0.0283168).toFixed(4)),
        normalizedUnit: 'm3',
        conversionNote: `${rawValue} ft³ × 0.028317 = ${(rawValue * 0.0283168).toFixed(2)} m³`,
      };
    }
    if (u === 'ccf') {
      return {
        normalizedQuantity: Number((rawValue * 2.83168).toFixed(4)),
        normalizedUnit: 'm3',
        conversionNote: `${rawValue} CCF × 2.83168 = ${(rawValue * 2.83168).toFixed(2)} m³`,
      };
    }
    if (u === 'mmbtu') {
      return {
        normalizedQuantity: Number((rawValue * 28.2637).toFixed(4)),
        normalizedUnit: 'm3',
        conversionNote: `${rawValue} MMBtu × 28.2637 = ${(rawValue * 28.2637).toFixed(2)} m³`,
      };
    }
    return {
      normalizedQuantity: Number(rawValue.toFixed(4)),
      normalizedUnit: 'm3',
      conversionNote: `${rawValue} m³`,
    };
  }

  if (category === 'LPG') {
    const target = preferredTargetUnit === 'kg' ? 'kg' : 'L';
    if (target === 'kg' && (u === 'l' || u === 'liter' || u === 'litre')) {
      return {
        normalizedQuantity: Number((rawValue * 0.54).toFixed(4)),
        normalizedUnit: 'kg',
        conversionNote: `${rawValue} L LPG × 0.54 kg/L = ${(rawValue * 0.54).toFixed(2)} kg`,
      };
    }
    if (target === 'L' && u === 'kg') {
      return {
        normalizedQuantity: Number((rawValue * 1.85185).toFixed(4)),
        normalizedUnit: 'L',
        conversionNote: `${rawValue} kg LPG × 1.85185 L/kg = ${(rawValue * 1.85185).toFixed(2)} L`,
      };
    }
    return {
      normalizedQuantity: Number(rawValue.toFixed(4)),
      normalizedUnit: u === 'kg' ? 'kg' : 'L',
      conversionNote: `${rawValue} ${u === 'kg' ? 'kg' : 'L'}`,
    };
  }

  if (category === 'Water') {
    if (u === 'l' || u === 'liter' || u === 'litre') {
      return {
        normalizedQuantity: Number((rawValue * 0.001).toFixed(4)),
        normalizedUnit: 'm3',
        conversionNote: `${rawValue} L × 0.001 = ${(rawValue * 0.001).toFixed(3)} m³`,
      };
    }
    return {
      normalizedQuantity: Number(rawValue.toFixed(4)),
      normalizedUnit: 'm3',
      conversionNote: `${rawValue} m³`,
    };
  }

  // Other Fuel
  if (u === 'tonne' || u === 'tonnes' || u === 'mt' || u === 't') {
    return {
      normalizedQuantity: Number((rawValue * 1000).toFixed(4)),
      normalizedUnit: 'kg',
      conversionNote: `${rawValue} t × 1,000 = ${(rawValue * 1000).toFixed(2)} kg`,
    };
  }
  return {
    normalizedQuantity: Number(rawValue.toFixed(4)),
    normalizedUnit: unit || 'kg',
    conversionNote: `${rawValue} ${unit || 'kg'}`,
  };
}

export function selectFactoryEmissionFactor(
  factors: EmissionFactor[],
  category: FactoryBillCategory,
  rawUnit: string,
  factory?: FactoryFacility,
  overrideFactorId?: string
): EmissionFactor {
  const active = factors.filter((f) => !f.deprecated);

  if (overrideFactorId) {
    const exact = factors.find((f) => f.id === overrideFactorId);
    if (exact) return exact;
  }

  if (category === 'Electricity') {
    if (factory?.gridFactorId) {
      const grid = active.find((f) => f.id === factory.gridFactorId) || factors.find((f) => f.id === factory.gridFactorId);
      if (grid) return grid;
    }
    return (
      active.find((f) => f.code === 'GRID_IN') ||
      active.find((f) => f.category === 'Electricity') ||
      factors[0]
    );
  }

  if (category === 'Diesel') {
    return active.find((f) => f.code === 'FUEL_DIESEL') || active[0];
  }
  if (category === 'Petrol') {
    return active.find((f) => f.code === 'FUEL_PETROL') || active.find((f) => f.code === 'FUEL_DIESEL') || active[0];
  }
  if (category === 'Natural Gas') {
    return active.find((f) => f.code === 'FUEL_NATGAS') || active[0];
  }
  if (category === 'LPG') {
    if ((rawUnit || '').toLowerCase() === 'kg') {
      return active.find((f) => f.code === 'FUEL_LPG_KG') || active.find((f) => f.code === 'FUEL_LPG') || active[0];
    }
    return active.find((f) => f.code === 'FUEL_LPG') || active.find((f) => f.code === 'FUEL_LPG_KG') || active[0];
  }
  if (category === 'Water') {
    return active.find((f) => f.code === 'WATER_SUPPLY') || active[0];
  }
  return active.find((f) => f.code === 'FUEL_OTHER') || active.find((f) => f.category === 'Fuel') || active[0];
}

export function detectDoubleCountingOverlap(
  existingCalculations: FactoryEmissionCalculation[],
  candidate: {
    ownerOrgId: string;
    factoryId: string;
    stageId: string;
    energyCategory: FactoryBillCategory;
    sourceType: 'Bill' | 'Sensor';
    periodStart: string;
    periodEnd: string;
  }
): { overlap: boolean; note?: string } {
  const active = existingCalculations.filter(
    (c) =>
      c.ownerOrgId === candidate.ownerOrgId &&
      !c.isReversal &&
      !c.reversedCalculationId &&
      !c.doubleCountExcluded &&
      c.factoryId === candidate.factoryId &&
      c.stageId === candidate.stageId &&
      c.energyCategory === candidate.energyCategory
  );

  const candStart = Date.parse(candidate.periodStart);
  const candEnd = Date.parse(candidate.periodEnd);
  if (Number.isNaN(candStart) || Number.isNaN(candEnd)) return { overlap: false };

  // Check opposite source type overlapping the same stage/category/date window
  const opposite = active.find((c) => {
    if (c.sourceType === candidate.sourceType) return false;
    const s = Date.parse(c.periodStart);
    const e = Date.parse(c.periodEnd);
    if (Number.isNaN(s) || Number.isNaN(e)) return false;
    return candStart <= e && candEnd >= s;
  });

  if (!opposite) return { overlap: false };

  return {
    overlap: true,
    note:
      candidate.sourceType === 'Sensor'
        ? `Excluded from net emissions total to prevent double counting: covered by verified ${opposite.sourceType} record (${opposite.sourceReference}).`
        : `Notice: Sensor readings (${opposite.sourceReference}) already exist in this period; review for metered overlap.`,
  };
}

export function computeFactoryEmissionCalculation(params: {
  id: string;
  ownerOrgId: string;
  sourceType: 'Bill' | 'Sensor';
  sourceRecordId: string;
  sourceReference: string;
  factoryId: string;
  departmentId: string;
  stageId: string;
  machineId?: string;
  productId?: string;
  billingOrReadingDate: string;
  periodStart: string;
  periodEnd: string;
  energyCategory: FactoryBillCategory;
  rawQuantity: number;
  rawUnit: string;
  factor: EmissionFactor;
  measurementQuality: MeasurementQuality;
  ledgerEventId: string;
  existingCalculations?: FactoryEmissionCalculation[];
  isDemoData?: boolean;
}): FactoryEmissionCalculation {
  const norm = normalizeEnergyQuantity(
    params.rawQuantity,
    params.rawUnit,
    params.energyCategory,
    params.factor.unit
  );
  const co2eKg = round2(Math.max(0, norm.normalizedQuantity * params.factor.kgCo2ePerUnit));
  const co2eTonnes = Number((co2eKg / 1000).toFixed(4));
  const scope = determineEmissionScope(params.energyCategory);

  const overlapCheck = params.existingCalculations
    ? detectDoubleCountingOverlap(params.existingCalculations, {
        ownerOrgId: params.ownerOrgId,
        factoryId: params.factoryId,
        stageId: params.stageId,
        energyCategory: params.energyCategory,
        sourceType: params.sourceType,
        periodStart: params.periodStart,
        periodEnd: params.periodEnd,
      })
    : { overlap: false };

  const breakdown = `${norm.normalizedQuantity} ${norm.normalizedUnit} × ${params.factor.kgCo2ePerUnit} kg CO2e/${params.factor.unit} (${params.factor.name} ${params.factor.version}) = ${co2eKg.toFixed(2)} kg CO2e (${scope})`;

  return {
    id: params.id,
    ownerOrgId: params.ownerOrgId,
    sourceType: params.sourceType,
    sourceRecordId: params.sourceRecordId,
    sourceReference: params.sourceReference,
    factoryId: params.factoryId,
    departmentId: params.departmentId,
    stageId: params.stageId,
    machineId: params.machineId,
    productId: params.productId,
    billingOrReadingDate: params.billingOrReadingDate,
    periodStart: params.periodStart,
    periodEnd: params.periodEnd,
    scope,
    energyCategory: params.energyCategory,
    activityQuantity: params.rawQuantity,
    activityUnit: params.rawUnit,
    normalizedQuantity: norm.normalizedQuantity,
    normalizedUnit: norm.normalizedUnit,
    factorId: params.factor.id,
    factorCode: params.factor.code,
    factorName: params.factor.name,
    factorVersion: params.factor.version,
    factorSource: params.factor.source,
    factorRegion: params.factor.region,
    factorKgCo2ePerUnit: params.factor.kgCo2ePerUnit,
    co2eKg,
    co2eTonnes,
    measurementQuality: params.measurementQuality,
    calculationBreakdown: breakdown,
    doubleCountExcluded: params.sourceType === 'Sensor' && overlapCheck.overlap,
    doubleCountNote: overlapCheck.note,
    ledgerEventId: params.ledgerEventId,
    createdAt: new Date().toISOString(),
    isDemoData: params.isDemoData,
  };
}
