import { Router } from 'express';
import { handleExplainAnomaly } from '../controllers/anomalyController.ts';
import {
  handleExtractBill,
  handleGenerateReportWorkbook,
  handleIotIngest,
  handleParseSensorFile,
} from '../controllers/factoryController.ts';
import { handleHealthCheck } from '../controllers/healthController.ts';

const apiRouter = Router();

apiRouter.get('/health', handleHealthCheck);
apiRouter.post('/explain-anomaly', handleExplainAnomaly);
apiRouter.post('/factory/bills/extract', handleExtractBill);
apiRouter.post('/factory/sensors/parse', handleParseSensorFile);
apiRouter.post('/factory/reports/xlsx', handleGenerateReportWorkbook);
apiRouter.post('/factory/iot/ingest', handleIotIngest);

export default apiRouter;
