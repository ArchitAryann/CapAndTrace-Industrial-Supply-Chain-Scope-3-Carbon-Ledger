import React, { useState } from 'react';
import { ChevronDown, ChevronRight, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { StatusBadge } from './StatusBadge';
import type { RollupNode } from '../types/domain';

interface BomEmissionsTreeProps {
  nodes: RollupNode[];
  onInspectNode?: (node: RollupNode) => void;
}

export const BomEmissionsTree: React.FC<BomEmissionsTreeProps> = ({ nodes, onInspectNode }) => {
  if (nodes.length === 0) {
    return (
      <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
        No BOM components defined for this batch yet.
      </div>
    );
  }

  return (
    <div className="divide-y divide-slate-100 dark:divide-slate-800">
      {nodes.map((node) => (
        <TreeBranch key={node.component.id} node={node} depth={0} onInspectNode={onInspectNode} />
      ))}
    </div>
  );
};

const TreeBranch: React.FC<{
  node: RollupNode;
  depth: number;
  onInspectNode?: (node: RollupNode) => void;
}> = ({ node, depth, onInspectNode }) => {
  const [expanded, setExpanded] = useState(true);
  const hasChildren = node.children.length > 0;

  return (
    <div>
      <div
        className="flex flex-col md:flex-row md:items-center justify-between gap-3 py-3 px-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
        style={{ paddingLeft: `${16 + depth * 24}px` }}
      >
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          {hasChildren ? (
            <button
              onClick={() => setExpanded((p) => !p)}
              aria-label={expanded ? 'Collapse component children' : 'Expand component children'}
              className="mt-0.5 p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 shrink-0"
            >
              {expanded ? (
                <ChevronDown className="w-4 h-4" />
              ) : (
                <ChevronRight className="w-4 h-4" />
              )}
            </button>
          ) : (
            <span className="w-6 shrink-0" />
          )}

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-slate-900 dark:text-white">
                {node.component.name}
              </span>
              <StatusBadge status={node.status} />
              {node.latestSubmission?.anomalyResult.flagged && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>{node.latestSubmission.anomalyResult.highestSeverity} Anomaly</span>
                </span>
              )}
              {node.latestSubmission &&
                !node.latestSubmission.anomalyResult.flagged &&
                node.latestSubmission.validationResult.valid && (
                  <span className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Validated</span>
                  </span>
                )}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>{node.component.stage}</span>
              <span aria-hidden="true">·</span>
              <span>{node.supplierName}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{node.component.massKg} kg</span>
              {node.latestSubmission && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    DQ {node.latestSubmission.dataQualityScore}/100
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4 pl-8 md:pl-0 shrink-0">
          <div className="w-28 hidden sm:block">
            <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1 tabular-nums">
              <span>Share</span>
              <span>{node.contributionPct.toFixed(1)}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
              <div
                className="h-full bg-emerald-600 dark:bg-emerald-500 rounded-full"
                style={{ width: `${Math.min(100, node.contributionPct)}%` }}
              />
            </div>
          </div>

          <div className="text-right min-w-[125px]">
            <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
              {node.totalCo2eKg.toFixed(2)} kg CO2e
            </div>
            {hasChildren && (
              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                own {node.ownCo2eKg.toFixed(1)} + sub {node.childrenCo2eKg.toFixed(1)}
              </div>
            )}
          </div>

          {onInspectNode && node.latestSubmission && (
            <button
              onClick={() => onInspectNode(node)}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors whitespace-nowrap"
            >
              Trace
            </button>
          )}
        </div>
      </div>

      {expanded && hasChildren && (
        <div>
          {node.children.map((child) => (
            <TreeBranch
              key={child.component.id}
              node={child}
              depth={depth + 1}
              onInspectNode={onInspectNode}
            />
          ))}
        </div>
      )}
    </div>
  );
};
