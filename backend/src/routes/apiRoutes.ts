import { Router } from 'express';
import { handleAiNavigate } from '../controllers/aiNavigationController.ts';
import { handleExplainAnomaly } from '../controllers/anomalyController.ts';
import {
  handleAuthLogin,
  handleAuthRegister,
  handleDemoSession,
  handleGetBusinessProfile,
  handleResetDemoProfiles,
  handleUpdateBusinessProfile,
} from '../controllers/businessProfileController.ts';
import {
  handleExtractBill,
  handleGenerateReportWorkbook,
  handleIotIngest,
  handleParseSensorFile,
} from '../controllers/factoryController.ts';
import { handleHealthCheck } from '../controllers/healthController.ts';
import { requireBusinessAuth } from '../services/sessionAuthService.ts';

const apiRouter = Router();

apiRouter.get('/health', handleHealthCheck);
apiRouter.post('/auth/login', handleAuthLogin);
apiRouter.post('/auth/demo-session', handleDemoSession);
apiRouter.post('/auth/register', handleAuthRegister);
apiRouter.post('/auth/reset-demo', handleResetDemoProfiles);

apiRouter.post('/ai/navigate', requireBusinessAuth, handleAiNavigate);

apiRouter.get('/business/profile', requireBusinessAuth, handleGetBusinessProfile);
apiRouter.get('/business/profile/:orgId', requireBusinessAuth, handleGetBusinessProfile);
apiRouter.put('/business/profile', requireBusinessAuth, handleUpdateBusinessProfile);
apiRouter.put('/business/profile/:orgId', requireBusinessAuth, handleUpdateBusinessProfile);

apiRouter.post('/explain-anomaly', handleExplainAnomaly);
apiRouter.post('/factory/bills/extract', handleExtractBill);
apiRouter.post('/factory/sensors/parse', handleParseSensorFile);
apiRouter.post('/factory/reports/xlsx', handleGenerateReportWorkbook);
apiRouter.post('/factory/iot/ingest', handleIotIngest);

export default apiRouter;
