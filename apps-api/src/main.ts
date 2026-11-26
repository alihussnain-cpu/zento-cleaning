import { resolve } from 'node:path';
import type { Request, Response } from 'express';
import 'dotenv/config';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    rawBody: true,
  });
  app.useBodyParser('json', { limit: '1mb' });
  app.enableCors({
    origin: process.env.WEB_ORIGIN?.split(',') || ['http://localhost:5173'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });
  if (process.env.ZENTO_WEB_ROOT) {
    const root = resolve(process.env.ZENTO_WEB_ROOT);
    app.useStaticAssets(root, {
      index: false,
      setHeaders(response, path) {
        response.setHeader('Cache-Control', /[\\/]assets[\\/]/.test(path)
          ? 'public, max-age=31536000, immutable' : 'no-cache');
      },
    });
    app.getHttpAdapter().getInstance().get(/^\/(?!api(?:\/|$))[^.]*$/, (_request: Request, response: Response) => {
      response.setHeader('Cache-Control', 'no-cache');
      response.setHeader('Referrer-Policy', 'same-origin');
      response.sendFile('index.html', { root });
    });
  }
  app.setGlobalPrefix('api');
  await app.listen(Number(process.env.PORT || 3000), '0.0.0.0');
}
bootstrap();
