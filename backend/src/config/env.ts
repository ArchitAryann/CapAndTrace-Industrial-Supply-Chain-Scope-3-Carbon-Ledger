import 'dotenv/config';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// backend/src/config -> workspace root is three levels up
const rootDir = path.resolve(__dirname, '../../..');
const frontendDir = path.resolve(rootDir, 'frontend');
const distDir = path.resolve(rootDir, 'dist');
const viteConfigPath = path.resolve(frontendDir, 'vite.config.ts');

export const ENV = {
  PORT: Number(process.env.PORT) || 3000,
  NODE_ENV: process.env.NODE_ENV || 'development',
  IS_PRODUCTION: process.env.NODE_ENV === 'production',
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',
  APP_URL: process.env.APP_URL || '',
  IOT_INGEST_KEY: process.env.IOT_INGEST_KEY || '',
  MQTT_BROKER_URL: process.env.MQTT_BROKER_URL || '',
};

export const PATHS = {
  rootDir,
  frontendDir,
  distDir,
  viteConfigPath,
};
