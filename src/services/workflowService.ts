import type {
  AppNotification,
  Approval,
  AuditLog,
  LedgerEventType,
  Role,
  Submission,
  SubmissionStatus,
  User,
} from '../types/domain';

/**
 * Enforced Approval State Machine:
 *   Draft -> Submitted
 *   Submitted -> Under Review | Needs Correction | Approved | Rejected
 *   Under Review -> Needs Correction | Approved | Rejected
 *   Needs Correction -> Submitted (via new correction revision)
 *   Approved -> Locked
 *   Rejected -> Needs Correction
 *   Locked -> (terminal, immutable)
 */
const ALLOWED_TRANSITIONS: Record<SubmissionStatus, SubmissionStatus[]> = {
  Draft: ['Submitted'],
  Submitted: ['Under Review', 'Needs Correction', 'Approved', 'Rejected'],
  'Under Review': ['Needs Correction', 'Approved', 'Rejected'],
  'Needs Correction': ['Submitted'],
  Approved: ['Locked'],
  Rejected: ['Needs Correction'],
  Locked: [],
};

export function canTransitionStatus(
  from: SubmissionStatus,
  to: SubmissionStatus
): { allowed: boolean; reason?: string } {
  if (from === 'Locked') {
    return {
      allowed: false,
      reason: 'Locked submissions are immutable and cannot be modified or transitioned.',
    };
  }
  const next = ALLOWED_TRANSITIONS[from] ?? [];
  if (!next.includes(to)) {
    return {
      allowed: false,
      reason: `Invalid state transition from "${from}" to "${to}". Allowed next states: ${next.join(', ') || 'None'}.`,
    };
  }
  return { allowed: true };
}

export function mapStatusToLedgerEventType(
  nextStatus: SubmissionStatus,
  isCorrectionRevision: boolean
): LedgerEventType | null {
  if (nextStatus === 'Submitted') {
    return isCorrectionRevision ? 'Corrected' : 'Submitted';
  }
  if (nextStatus === 'Needs Correction') return 'CorrectionRequested';
  if (nextStatus === 'Approved') return 'Approved';
  if (nextStatus === 'Rejected') return 'Rejected';
  if (nextStatus === 'Locked') return 'Locked';
  return null;
}

export function createWorkflowAuditLog(params: {
  actor: User;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
}): AuditLog {
  return {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    actorUserId: params.actor.id,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    action: params.action,
    entityType: params.entityType,
    entityId: params.entityId,
    summary: params.summary,
    createdAt: new Date().toISOString(),
  };
}

export function createWorkflowNotification(params: {
  targetRole: Role | 'all';
  targetOrgId?: string;
  title: string;
  message: string;
  severity: AppNotification['severity'];
  linkView?: string;
}): AppNotification {
  return {
    id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    targetRole: params.targetRole,
    targetOrgId: params.targetOrgId,
    title: params.title,
    message: params.message,
    severity: params.severity,
    read: false,
    createdAt: new Date().toISOString(),
    linkView: params.linkView,
  };
}

export function createApprovalRecord(params: {
  submission: Submission;
  action: Approval['action'];
  actorUserId: string;
  comment: string;
}): Approval {
  return {
    id: `apr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    submissionId: params.submission.id,
    batchId: params.submission.batchId,
    componentId: params.submission.componentId,
    action: params.action,
    actorUserId: params.actorUserId,
    comment: params.comment,
    createdAt: new Date().toISOString(),
  };
}
