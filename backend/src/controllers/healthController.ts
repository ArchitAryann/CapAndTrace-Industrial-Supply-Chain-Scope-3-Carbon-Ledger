import type { Request, Response } from 'express';
import { ENV } from '../config/env.ts';

export function handleHealthCheck(_req: Request, res: Response) {
  return res.json({
    status: 'ok',
    service: 'capandtrace-backend',
    environment: ENV.NODE_ENV,
    timestamp: new Date().toISOString(),
  });
}
