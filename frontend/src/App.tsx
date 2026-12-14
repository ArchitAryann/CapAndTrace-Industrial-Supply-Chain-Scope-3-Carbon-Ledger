import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Layout } from './layouts/Layout';
import { LoginScreen } from './components/LoginScreen';
import { AdminPage } from './pages/AdminPage';
import { ArchitecturePage } from './pages/ArchitecturePage';
import { BusinessDashboardSelectionPage } from './pages/BusinessDashboardSelectionPage';
import { DashboardPage } from './pages/DashboardPage';
import { LedgerExplorerPage } from './pages/LedgerExplorerPage';
import { ProductsBomPage } from './pages/ProductsBomPage';
import { PublicPassportPage } from './pages/PublicPassportPage';
import { ReportsPage } from './pages/ReportsPage';
import { ReviewQueuePage } from './pages/ReviewQueuePage';
import { ScenariosPage } from './pages/ScenariosPage';
import { SupplierPortalPage } from './pages/SupplierPortalPage';
import { SupplyChainLedgerPage } from './pages/SupplyChainLedgerPage';
import { FactoryOverviewPage } from './pages/FactoryOverviewPage';
import { UploadBillsPage } from './pages/UploadBillsPage';
import { SensorMonitoringPage } from './pages/SensorMonitoringPage';
import { ProductionAnalysisPage } from './pages/ProductionAnalysisPage';
import { FactoryAnomaliesPage } from './pages/FactoryAnomaliesPage';
import { FactoryReportsPage } from './pages/FactoryReportsPage';

const AppRouter: React.FC = () => {
  const { loading, currentUser, activeView, passportToken } = useApp();

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Initializing CapAndTrace SHA-256 Ledger…
          </p>
        </div>
      </div>
    );
  }

  // Public QR Product Passport route requires no login
  if (passportToken || activeView === 'passport') {
    return <PublicPassportPage />;
  }

  if (!currentUser) {
    return <LoginScreen />;
  }

  const renderView = () => {
    switch (activeView) {
      case 'business-home':
        return <BusinessDashboardSelectionPage />;
      case 'dashboard':
        return <DashboardPage />;
      case 'factory-overview':
        return <FactoryOverviewPage />;
      case 'bill-upload':
        return <UploadBillsPage />;
      case 'sensor-monitoring':
        return <SensorMonitoringPage />;
      case 'production-analysis':
        return <ProductionAnalysisPage />;
      case 'factory-anomalies':
        return <FactoryAnomaliesPage />;
      case 'factory-reports':
        return <FactoryReportsPage />;
      case 'supply-chain-ledger':
        return <SupplyChainLedgerPage />;
      case 'products':
        return currentUser.role === 'manufacturer' ? <ProductsBomPage /> : <BusinessDashboardSelectionPage />;
      case 'supplier':
        return <SupplierPortalPage />;
      case 'review':
        return currentUser.role === 'supplier' ? <SupplierPortalPage /> : <ReviewQueuePage />;
      case 'scenarios':
        return currentUser.role === 'manufacturer' ? <ScenariosPage /> : <BusinessDashboardSelectionPage />;
      case 'ledger':
        return <LedgerExplorerPage />;
      case 'reports':
        return currentUser.role === 'supplier' ? <SupplierPortalPage /> : <ReportsPage />;
      case 'admin':
        return currentUser.role === 'admin' ? <AdminPage /> : <BusinessDashboardSelectionPage />;
      case 'architecture':
        return <ArchitecturePage />;
      default:
        return <BusinessDashboardSelectionPage />;
    }
  };

  return <Layout>{renderView()}</Layout>;
};

export default function App() {
  return (
    <AppProvider>
      <AppRouter />
    </AppProvider>
  );
}
