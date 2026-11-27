import { config } from '../config/env';

type LogLevel = 'INFO' | 'WARN' | 'ERROR' | 'DEBUG';

function formatLog(level: LogLevel, message: string, meta?: Record<string, unknown>): string {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    instanceId: config.instanceId,
    message,
    ...(meta ? { meta } : {})
  };
  return JSON.stringify(entry);
}

export const logger = {
  info(message: string, meta?: Record<string, unknown>): void {
    console.log(formatLog('INFO', message, meta));
  },
  warn(message: string, meta?: Record<string, unknown>): void {
    console.warn(formatLog('WARN', message, meta));
  },
  error(message: string, meta?: Record<string, unknown>): void {
    console.error(formatLog('ERROR', message, meta));
  },
  debug(message: string, meta?: Record<string, unknown>): void {
    if (config.nodeEnv !== 'production') {
      console.debug(formatLog('DEBUG', message, meta));
    }
  }
};