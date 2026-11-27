import dotenv from 'dotenv';

dotenv.config();

export interface AppConfig {
  nodeEnv: string;
  port: number;
  instanceId: string;
  mongoUri: string;
  externalServiceUrl: string;
  externalServiceTimeoutMs: number;
  simulateCrashBeforeSave: boolean;
}

export const config: AppConfig = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '3000', 10),
  instanceId: process.env.INSTANCE_ID || `instance-${process.pid}`,
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/webhook_service',
  externalServiceUrl: process.env.EXTERNAL_SERVICE_URL || 'http://localhost:4000',
  externalServiceTimeoutMs: parseInt(process.env.EXTERNAL_SERVICE_TIMEOUT_MS || '5000', 10),
  simulateCrashBeforeSave: process.env.SIMULATE_CRASH_BEFORE_SAVE === 'true'
};