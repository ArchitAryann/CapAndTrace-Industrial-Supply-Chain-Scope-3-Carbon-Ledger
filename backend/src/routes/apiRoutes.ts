import { Router } from 'express';
import { handleExplainAnomaly } from '../controllers/anomalyController.ts';
import { handleHealthCheck } from '../controllers/healthController.ts';

const apiRouter = Router();

apiRouter.get('/health', handleHealthCheck);
apiRouter.post('/explain-anomaly', handleExplainAnomaly);

export default apiRouter;
