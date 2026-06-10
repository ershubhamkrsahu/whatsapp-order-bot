import { Request, Response } from 'express';
import { database } from '../database/prisma';

export const healthCheck = (req: Request, res: Response) => {
  res.status(200).json({ status: 'ok' });
};

export const databaseHealthCheck = async (req: Request, res: Response) => {
  try {
    await database.prisma.$queryRaw`SELECT 1`;
    res.status(200).json({ status: 'connected' });
  } catch (error) {
    res.status(500).json({ status: 'disconnected', error: String(error) });
  }
};
