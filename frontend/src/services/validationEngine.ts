import type {
  AdminThresholds,
  Component,
  EmissionFactor,
  IndustryTemplate,
  Submission,
  ValidationIssue,
  ValidationResult,
} from '../types/domain';

export interface ValidateSubmissionInput {
  submission: Pick<
    Submission,
    | 'id'
    | 'batchId'
    | 'componentId'
    | 'stage'
    | 'lines'
    | 'totalCo2eKg'
    | 'evidence'
    | 'productionOutputUnits'
    | 'parentSubmissionId'
  >;
  component: Component;
  parentComponent?: Component | null;
  siblingComponents?: Component[];
  template?: IndustryTemplate | null;
  allSubmissions: Submission[];
  factors: EmissionFactor[];
  thresholds: AdminThresholds;
}

/**
 * Pure validation engine checking:
 *  1. Missing required stage fields (from industry template)
 *  2. Invalid or mismatched units vs selected emission factor
 *  3. Negative or non-finite numeric values
 *  4. Duplicate active submissions for the same component & batch
 *  5. Unrealistic values exceeding configured threshold
 *  6. Outdated or deprecated emission factor versions
 *  7. Component mass > parent mass (and aggregate children mass > parent mass)
 *  8. Missing evidence on high-impact submissions
 */
export function validateSubmission(input: ValidateSubmissionInput): ValidationResult {
  const {
    submission,
    component,
    parentComponent,
    siblingComponents = [],
    template,
    allSubmissions,
    factors,
    thresholds,
  } = input;

  const issues: ValidationIssue[] = [];
  const factorMap = new Map(factors.map((f) => [f.id, f]));

  // 1. Check required template fields for this stage
  if (template) {
    const stageDef = template.stages.find((s) => s.stageName === submission.stage);
    if (stageDef) {
      for (const reqField of stageDef.fields.filter((f) => f.required)) {
        const matched = submission.lines.find((l) => l.fieldKey === reqField.key);
        if (!matched || matched.activityValue === undefined || matched.activityValue === null) {
          issues.push({
            code: 'MISSING_REQUIRED_FIELD',
            severity: 'error',
            field: reqField.key,
            message: `Required field "${reqField.label}" (${reqField.unit}) is missing.`,
          });
        }
      }
    }
  }

  if (submission.lines.length === 0) {
    issues.push({
      code: 'EMPTY_ACTIVITY_LINES',
      severity: 'error',
      message: 'At least one activity data line is required.',
    });
  }

  if (!Number.isFinite(submission.productionOutputUnits) || submission.productionOutputUnits <= 0) {
    issues.push({
      code: 'INVALID_PRODUCTION_OUTPUT',
      severity: 'error',
      field: 'productionOutputUnits',
      message: 'Production output quantity must be greater than zero.',
    });
  }

  // 2, 3, 5, 6. Per-line checks
  for (const line of submission.lines) {
    if (!Number.isFinite(line.activityValue) || line.activityValue < 0) {
      issues.push({
        code: 'NEGATIVE_VALUE',
        severity: 'error',
        field: line.fieldKey,
        message: `"${line.label}" contains a negative or invalid value (${line.activityValue}).`,
      });
    }

    const factor = factorMap.get(line.factorId);
    if (!factor) {
      issues.push({
        code: 'UNKNOWN_EMISSION_FACTOR',
        severity: 'error',
        field: line.fieldKey,
        message: `Emission factor "${line.factorId}" on "${line.label}" was not found in the library.`,
      });
    } else {
      // Unit mismatch check
      if (factor.unit.toLowerCase() !== line.unit.toLowerCase()) {
        issues.push({
          code: 'UNIT_MISMATCH',
          severity: 'error',
          field: line.fieldKey,
          message: `Unit mismatch on "${line.label}": submitted "${line.unit}", but factor "${factor.name}" expects "${factor.unit}".`,
        });
      }

      // Outdated / deprecated factor check
      const newerVersions = factors.filter(
        (f) => f.code === factor.code && !f.deprecated && f.id !== factor.id && f.version > factor.version
      );
      if (factor.deprecated || newerVersions.length > 0) {
        const latest = newerVersions[0];
        issues.push({
          code: 'OUTDATED_EMISSION_FACTOR',
          severity: 'warning',
          field: line.fieldKey,
          message: latest
            ? `Emission factor "${factor.name}" (${factor.version}) has a newer active version (${latest.version}). Please verify factor selection.`
            : `Emission factor "${factor.name}" (${factor.version}) is marked deprecated.`,
        });
      }
    }

    // Unrealistic extreme value check
    if (line.co2eKg > thresholds.maxUnrealisticLineCo2eKg) {
      issues.push({
        code: 'UNREALISTIC_LINE_VALUE',
        severity: 'warning',
        field: line.fieldKey,
        message: `"${line.label}" calculates to ${line.co2eKg.toLocaleString()} kg CO2e, exceeding the single-line sanity ceiling (${thresholds.maxUnrealisticLineCo2eKg.toLocaleString()} kg CO2e).`,
      });
    }
  }

  // 4. Duplicate submission check (ignore self and parent revision chain)
  const duplicate = allSubmissions.find(
    (s) =>
      s.id !== submission.id &&
      s.id !== submission.parentSubmissionId &&
      s.batchId === submission.batchId &&
      s.componentId === submission.componentId &&
      s.status !== 'Rejected' &&
      s.status !== 'Needs Correction'
  );
  if (duplicate && !submission.parentSubmissionId) {
    issues.push({
      code: 'DUPLICATE_SUBMISSION',
      severity: 'warning',
      message: `Another active submission (${duplicate.id}, status: ${duplicate.status}) already exists for this component in the same batch.`,
    });
  }

  // 7. Component mass > parent mass check
  if (parentComponent && component.massKg > parentComponent.massKg && parentComponent.massKg > 0) {
    issues.push({
      code: 'MASS_EXCEEDS_PARENT',
      severity: 'error',
      field: 'massKg',
      message: `Component mass (${component.massKg} kg) exceeds parent "${parentComponent.name}" mass (${parentComponent.massKg} kg).`,
    });
  }

  if (parentComponent && siblingComponents.length > 0 && parentComponent.massKg > 0) {
    const sumChildrenMass = siblingComponents.reduce((acc, c) => acc + c.massKg, 0);
    if (sumChildrenMass > parentComponent.massKg * 1.05) {
      issues.push({
        code: 'CHILDREN_MASS_EXCEEDS_PARENT',
        severity: 'warning',
        message: `Combined child component mass (${sumChildrenMass.toFixed(1)} kg) exceeds parent "${parentComponent.name}" mass (${parentComponent.massKg} kg).`,
      });
    }
  }

  // 8. Missing evidence on high-impact submissions
  if (submission.totalCo2eKg >= thresholds.highImpactEvidenceKg && submission.evidence.length === 0) {
    issues.push({
      code: 'MISSING_HIGH_IMPACT_EVIDENCE',
      severity: 'warning',
      field: 'evidence',
      message: `Submissions at or above ${thresholds.highImpactEvidenceKg} kg CO2e require supporting evidence (utility bill, mill certificate, or metered log).`,
    });
  }

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;

  return {
    valid: errorCount === 0,
    errorCount,
    warningCount,
    issues,
    checkedAt: new Date().toISOString(),
  };
}
