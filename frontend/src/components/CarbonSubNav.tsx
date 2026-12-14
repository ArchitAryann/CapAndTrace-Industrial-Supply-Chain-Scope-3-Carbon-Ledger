import React from 'react';
import {
  Activity,
  AlertOctagon,
  BarChart3,
  Factory,
  FileDown,
  FileUp,
  Layers,
} from 'lucide-react';
import { useApp, type NavView } from '../context/AppContext';
import { getVisibleFactoryAnomaliesForUser } from '../services/repository';

interface SubTab {
  id: NavView;
  label: string;
  shortLabel: string;
  icon: React.ReactNode;
}

export const CarbonSubNav: React.FC = () => {
  const { db, currentUser, activeView, setActiveView } = useApp();

  const openAnomalyCount =
    db && currentUser
      ? getVisibleFactoryAnomaliesForUser(db, currentUser).filter(
          (a) => a.status === 'Open' || a.status === 'Investigating'
        ).length
      : 0;

  const tabs: SubTab[] = [
    {
      id: 'dashboard',
      label: 'Supply Chain Scope 3',
      shortLabel: 'Scope 3',
      icon: <BarChart3 className="w-3.5 h-3.5" />,
    },
    {
      id: 'factory-overview',
      label: 'Factory Overview',
      shortLabel: 'Factory',
      icon: <Factory className="w-3.5 h-3.5" />,
    },
    {
      id: 'bill-upload',
      label: 'Upload Bills & Calculate',
      shortLabel: 'Upload Bills',
      icon: <FileUp className="w-3.5 h-3.5" />,
    },
    {
      id: 'sensor-monitoring',
      label: 'Sensor Data Monitoring',
      shortLabel: 'Sensors',
      icon: <Activity className="w-3.5 h-3.5" />,
    },
    {
      id: 'production-analysis',
      label: 'Production Analysis',
      shortLabel: 'Production',
      icon: <Layers className="w-3.5 h-3.5" />,
    },
    {
      id: 'factory-anomalies',
      label: 'Anomaly Detection',
      shortLabel: 'Anomalies',
      icon: <AlertOctagon className="w-3.5 h-3.5" />,
    },
    {
      id: 'factory-reports',
      label: 'Download Reports',
      shortLabel: 'Reports',
      icon: <FileDown className="w-3.5 h-3.5" />,
    },
  ];

  return (
    <div className="no-print p-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
      <div className="flex items-center gap-1 min-w-max">
        {tabs.map((tab) => {
          const isActive = activeView === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveView(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {tab.id === 'factory-anomalies' && openAnomalyCount > 0 && (
                <span
                  className={`ml-0.5 px-1.5 py-0.5 text-[10px] font-semibold rounded tabular-nums ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {openAnomalyCount}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
