import mongoose from 'mongoose';
import { logger } from '../utils/logger';

export async function connectDatabase(mongoUri: string): Promise<void> {
  mongoose.set('strictQuery', true);

  mongoose.connection.on('error', (err) => {
    logger.error('MongoDB connection error', { error: err.message });
  });

  mongoose.connection.on('disconnected', () => {
    logger.warn('MongoDB disconnected');
  });

  await mongoose.connect(mongoUri);
  logger.info('Connected to MongoDB', { uri: mongoUri.replace(/\/\/.*@/, '//***@') });
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
}