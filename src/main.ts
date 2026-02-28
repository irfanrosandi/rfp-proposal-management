import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import helmet from 'helmet';
import { existsSync, mkdirSync } from 'fs';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const configService = app.get(ConfigService);

  app.use(helmet());

  app.enableCors({
    origin: configService.get<string>('CORS_ORIGIN', 'http://localhost:3000'),
    methods: 'GET,POST,PUT,PATCH,DELETE',
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.useGlobalFilters(new HttpExceptionFilter());

  const swaggerConfig = new DocumentBuilder()
    .setTitle('RFP Proposal Management API')
    .setDescription('Backend API for the RFP Tool Proposal Management feature')
    .setVersion('1.0')
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document);

  const uploadPath = configService.get<string>(
    'UPLOAD_PATH',
    './uploads/documents',
  );
  const pdfPath = configService.get<string>(
    'PDF_STORAGE_PATH',
    './uploads/pdfs',
  );
  if (!existsSync(uploadPath)) mkdirSync(uploadPath, { recursive: true });
  if (!existsSync(pdfPath)) mkdirSync(pdfPath, { recursive: true });

  const port = configService.get<number>('PORT', 3001);
  await app.listen(port);
}
void bootstrap();
