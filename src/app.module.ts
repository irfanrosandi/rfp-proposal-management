import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ServeStaticModule } from '@nestjs/serve-static';
import { join } from 'path';
import { PrismaModule } from './prisma/prisma.module';
import { ProposalsModule } from './proposals/proposals.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ServeStaticModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => [
        {
          rootPath: join(
            process.cwd(),
            configService.get<string>('PDF_STORAGE_PATH', './uploads/pdfs'),
          ),
          serveRoot: '/pdfs',
          serveStaticOptions: { index: false },
        },
      ],
    }),
    PrismaModule,
    ProposalsModule,
  ],
})
export class AppModule {}
