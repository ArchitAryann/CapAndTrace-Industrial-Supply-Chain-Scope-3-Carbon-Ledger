import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  FileEdit,
  Info,
  Lock,
  XCircle,
} from 'lucide-react';
import type { AnomalySeverity, SubmissionStatus } from '../types/domain';

export const StatusBadge: React.FC<{ status: SubmissionStatus | 'Pending' }> = ({ status }) => {
  const styles: Record<SubmissionStatus | 'Pending', { cls: string; icon: React.ReactNode }> = {
    Draft: {
      cls: 'text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700',
      icon: <FileEdit className="w-3.5 h-3.5" />,
    },
    Pending: {
      cls: 'text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700',
      icon: <Clock className="w-3.5 h-3.5" />,
    },
    Submitted: {
      cls: 'text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/60 border-sky-200 dark:border-sky-800',
      icon: <Clock className="w-3.5 h-3.5" />,
    },
    'Under Review': {
      cls: 'text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800',
      icon: <Eye className="w-3.5 h-3.5" />,
    },
    'Needs Correction': {
      cls: 'text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800',
      icon: <AlertTriangle className="w-3.5 h-3.5" />,
    },
    Approved: {
      cls: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800',
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    },
    Rejected: {
      cls: 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800',
      icon: <XCircle className="w-3.5 h-3.5" />,
    },
    Locked: {
      cls: 'text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border-teal-200 dark:border-teal-800',
      icon: <Lock className="w-3.5 h-3.5" />,
    },
  };

  const item = styles[status] ?? styles.Pending;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium rounded-md border whitespace-nowrap shrink-0 ${item.cls}`}
    >
      {item.icon}
      <span>{status}</span>
    </span>
  );
};

export const SeverityBadge: React.FC<{ severity: AnomalySeverity }> = ({ severity }) => {
  if (severity === 'Critical') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold rounded-md border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 whitespace-nowrap shrink-0">
        <AlertCircle className="w-3.5 h-3.5" />
        <span>Critical</span>
      </span>
    );
  }
  if (severity === 'Warning') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold rounded-md border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 whitespace-nowrap shrink-0">
        <AlertTriangle className="w-3.5 h-3.5" />
        <span>Warning</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold rounded-md border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 whitespace-nowrap shrink-0">
      <Info className="w-3.5 h-3.5" />
      <span>Info</span>
    </span>
  );
};
