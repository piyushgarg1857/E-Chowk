import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { WsAdapter } from '@nestjs/platform-ws';
import { HttpExceptionFilter } from './common/http/http-exception.filter';
import type { NextFunction, Request, Response } from 'express';

function getCorsOrigins(): boolean | string[] {
  const configured = process.env.CORS_ORIGINS;
  if (!configured || configured === '*') {
    return true;
  }
  return configured
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function otpRateLimit(req: Request, res: Response, next: NextFunction) {
  const path = req.path || '';
  if (
    req.method === 'POST' &&
    (path === '/auth/send-otp' ||
      path === '/auth/send-email-otp' ||
      path === '/auth/verify-otp' ||
      path === '/auth/verify-email-otp')
  ) {
    const ip =
      String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
      req.socket.remoteAddress ||
      'unknown';
    const isSend = path.includes('send-');
    const maxHits = isSend ? 5 : 10;
    const windowMs = 60_000;
    const key = `${ip}:${path}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);

    if (!bucket || bucket.resetAt <= now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    } else if (bucket.count >= maxHits) {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many OTP requests. Please wait a minute and try again.',
          statusCode: 429,
          timestamp: new Date().toISOString(),
          path,
        },
      });
      return;
    } else {
      bucket.count += 1;
    }

    // Periodic cleanup to keep memory bounded
    if (rateBuckets.size > 5000) {
      for (const [k, v] of rateBuckets.entries()) {
        if (v.resetAt <= now) rateBuckets.delete(k);
      }
    }
  }
  next();
}

function securityHeaders(_req: Request, res: Response, next: NextFunction) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-XSS-Protection', '0');
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.use(securityHeaders);
  app.use(otpRateLimit);

  app.enableCors({
    origin: getCorsOrigins(),
    credentials: true,
  });

  app.useGlobalFilters(new HttpExceptionFilter());

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  app.useWebSocketAdapter(new WsAdapter(app));

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port, '0.0.0.0');

  console.log(`E-Chowk API running on port ${port}`);
}

bootstrap();
