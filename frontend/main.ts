import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiGatewayAppModule } from './app.module';
import { GlobalExceptionFilter } from './filters/global-exception.filter';

async function bootstrap() {
  const app = await NestFactory.create(ApiGatewayAppModule);
  const cfg = app.get(ConfigService);
  const port = cfg.get<number>('API_GATEWAY_PORT', 3000);
  const logger = new Logger('ApiGateway');

  // Allow the React dev server (and production origin) to call the gateway
  app.enableCors({
    origin: cfg.get('FRONTEND_ORIGIN', 'http://localhost:5173'),
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type'],
  });

  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }),
  );

  // Shapes all errors into { statusCode, error, message, timestamp, path }
  app.useGlobalFilters(new GlobalExceptionFilter());

  await app.listen(port);
  logger.log(`API Gateway running on http://localhost:${port}`);
}
bootstrap();
