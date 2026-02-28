import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { GeminiService } from '../src/gemini/gemini.service';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';

describe('Proposals API (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  const mockGeminiService = {
    tellMagicBackpackStory: jest
      .fn()
      .mockResolvedValue('Once upon a time there was a magic backpack...'),
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(GeminiService)
      .useValue(mockGeminiService)
      .compile();

    app = moduleFixture.createNestApplication();

    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalFilters(new HttpExceptionFilter());

    await app.init();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await prisma.answer.deleteMany();
    await prisma.document.deleteMany();
    await prisma.proposal.deleteMany();
    mockGeminiService.tellMagicBackpackStory.mockClear();
  });

  afterAll(async () => {
    await prisma.answer.deleteMany();
    await prisma.document.deleteMany();
    await prisma.proposal.deleteMany();
    await app.close();
  });

  describe('GET /proposals', () => {
    it('should return 200 with empty proposals array initially', () => {
      return request(app.getHttpServer())
        .get('/proposals')
        .expect(200)
        .expect((res) => {
          expect(res.body.proposals).toEqual([]);
        });
    });

    it('should return 200 with proposals array', async () => {
      await prisma.proposal.create({ data: { name: 'Test Proposal' } });

      return request(app.getHttpServer())
        .get('/proposals')
        .expect(200)
        .expect((res) => {
          expect(res.body.proposals).toHaveLength(1);
          expect(res.body.proposals[0].name).toBe('Test Proposal');
          expect(res.body.proposals[0].status).toBe('DRAFT');
        });
    });
  });

  describe('POST /proposals', () => {
    it('should return 201 with created proposal', () => {
      return request(app.getHttpServer())
        .post('/proposals')
        .send({ name: 'New Proposal' })
        .expect(201)
        .expect((res) => {
          expect(res.body.id).toBeDefined();
          expect(res.body.name).toBe('New Proposal');
          expect(res.body.status).toBe('DRAFT');
        });
    });

    it('should return 400 if name is missing', () => {
      return request(app.getHttpServer())
        .post('/proposals')
        .send({})
        .expect(400);
    });

    it('should return 400 if name is empty', () => {
      return request(app.getHttpServer())
        .post('/proposals')
        .send({ name: '' })
        .expect(400);
    });

    it('should return 400 if extra properties are provided', () => {
      return request(app.getHttpServer())
        .post('/proposals')
        .send({ name: 'Test', extraField: 'not allowed' })
        .expect(400);
    });
  });

  describe('POST /proposals/:id/documents', () => {
    it('should return 404 for non-existent proposal', () => {
      return request(app.getHttpServer())
        .post('/proposals/00000000-0000-0000-0000-000000000000/documents')
        .attach('files', Buffer.from('test content'), {
          filename: 'test.txt',
          contentType: 'text/plain',
        })
        .expect(404);
    });

    it('should return 400 for non-UUID id parameter', () => {
      return request(app.getHttpServer())
        .post('/proposals/not-a-uuid/documents')
        .expect(400);
    });

    it('should upload a valid document', async () => {
      const proposal = await prisma.proposal.create({
        data: { name: 'Doc Test' },
      });

      return request(app.getHttpServer())
        .post(`/proposals/${proposal.id}/documents`)
        .attach('files', Buffer.from('test content'), {
          filename: 'test.txt',
          contentType: 'text/plain',
        })
        .expect(201)
        .expect((res) => {
          expect(res.body.documents).toHaveLength(1);
          expect(res.body.documents[0].originalName).toBe('test.txt');
        });
    });

    it('should return 400 for disallowed file type', async () => {
      const proposal = await prisma.proposal.create({
        data: { name: 'File Type Test' },
      });

      return request(app.getHttpServer())
        .post(`/proposals/${proposal.id}/documents`)
        .attach('files', Buffer.from('fake image content'), {
          filename: 'image.png',
          contentType: 'image/png',
        })
        .expect(400);
    });

    it('should return 400 for file exceeding 5MB', async () => {
      const proposal = await prisma.proposal.create({
        data: { name: 'File Size Test' },
      });

      const oversizedBuffer = Buffer.alloc(6 * 1024 * 1024, 'a'); // 6MB

      return request(app.getHttpServer())
        .post(`/proposals/${proposal.id}/documents`)
        .attach('files', oversizedBuffer, {
          filename: 'large.txt',
          contentType: 'text/plain',
        })
        .expect(400);
    });

    it('should return 400 when total document count would exceed 10', async () => {
      const proposal = await prisma.proposal.create({
        data: { name: 'Doc Count Test' },
      });

      // Seed 10 document records directly
      await prisma.document.createMany({
        data: Array.from({ length: 10 }, (_, i) => ({
          proposalId: proposal.id,
          originalName: `doc${i}.txt`,
          storageName: `storage${i}.txt`,
          mimeType: 'text/plain',
          size: 100,
        })),
      });

      return request(app.getHttpServer())
        .post(`/proposals/${proposal.id}/documents`)
        .attach('files', Buffer.from('one more'), {
          filename: 'extra.txt',
          contentType: 'text/plain',
        })
        .expect(400);
    });
  });

  describe('POST /proposals/:id/assess', () => {
    it('should return 200 with questions, stub, and timerStartedAt', async () => {
      const proposal = await prisma.proposal.create({
        data: { name: 'Assess Test' },
      });

      return request(app.getHttpServer())
        .post(`/proposals/${proposal.id}/assess`)
        .send({ summary: 'This is a test summary for the RFP.' })
        .expect(200)
        .expect((res) => {
          expect(res.body.questions).toHaveLength(5);
          expect(res.body.stub).toBeDefined();
          expect(res.body.timerStartedAt).toBeDefined();
        });
    });

    it('should return 404 for non-existent proposal', () => {
      return request(app.getHttpServer())
        .post('/proposals/00000000-0000-0000-0000-000000000000/assess')
        .send({ summary: 'Test summary' })
        .expect(404);
    });

    it('should return 400 if summary is missing', async () => {
      const proposal = await prisma.proposal.create({
        data: { name: 'Test' },
      });

      return request(app.getHttpServer())
        .post(`/proposals/${proposal.id}/assess`)
        .send({})
        .expect(400);
    });

    it('should return 400 if summary exceeds 1000 words', async () => {
      const proposal = await prisma.proposal.create({
        data: { name: 'Test' },
      });
      const longSummary = Array(1001).fill('word').join(' ');

      return request(app.getHttpServer())
        .post(`/proposals/${proposal.id}/assess`)
        .send({ summary: longSummary })
        .expect(400);
    });
  });

  describe('POST /proposals/:id/answer', () => {
    it('should return 400 if proposal is not ASSESSED', async () => {
      const proposal = await prisma.proposal.create({
        data: { name: 'Draft Proposal' },
      });

      return request(app.getHttpServer())
        .post(`/proposals/${proposal.id}/answer`)
        .send({ answers: ['A1'] })
        .expect(400);
    });

    it('should return 200 with pdfUrl for assessed proposal', async () => {
      const proposal = await prisma.proposal.create({
        data: {
          name: 'Assessed Proposal',
          status: 'ASSESSED',
          summary: 'Test summary',
          timerStartedAt: new Date(),
        },
      });

      return request(app.getHttpServer())
        .post(`/proposals/${proposal.id}/answer`)
        .send({ answers: ['Budget: $50k', 'Timeline: 3 months'] })
        .expect(200)
        .expect((res) => {
          expect(res.body.pdfUrl).toBeDefined();
          expect(res.body.pdfUrl).toContain('/pdfs/');
        });
    });

    it('should return 408 if timer expired', async () => {
      const proposal = await prisma.proposal.create({
        data: {
          name: 'Expired Proposal',
          status: 'ASSESSED',
          summary: 'Test summary',
          timerStartedAt: new Date(Date.now() - 16 * 60 * 1000),
        },
      });

      return request(app.getHttpServer())
        .post(`/proposals/${proposal.id}/answer`)
        .send({ answers: ['A1'] })
        .expect(408);
    });

    it('should return 400 if answers array is empty', async () => {
      const proposal = await prisma.proposal.create({
        data: {
          name: 'Test',
          status: 'ASSESSED',
          summary: 'Test',
          timerStartedAt: new Date(),
        },
      });

      return request(app.getHttpServer())
        .post(`/proposals/${proposal.id}/answer`)
        .send({ answers: [] })
        .expect(400);
    });

    it('should return 404 for non-existent proposal', () => {
      return request(app.getHttpServer())
        .post('/proposals/00000000-0000-0000-0000-000000000000/answer')
        .send({ answers: ['A1'] })
        .expect(404);
    });
  });

  describe('POST /proposals/:id/quote', () => {
    it('should return 200 with status QUOTE_REQUESTED', async () => {
      const proposal = await prisma.proposal.create({
        data: { name: 'Complete Proposal', status: 'COMPLETED' },
      });

      return request(app.getHttpServer())
        .post(`/proposals/${proposal.id}/quote`)
        .expect(200)
        .expect((res) => {
          expect(res.body.id).toBe(proposal.id);
          expect(res.body.status).toBe('QUOTE_REQUESTED');
          expect(res.body.quoteRequestedAt).toBeDefined();
        });
    });

    it('should return 400 if proposal is not COMPLETED', async () => {
      const proposal = await prisma.proposal.create({
        data: { name: 'Draft Proposal' },
      });

      return request(app.getHttpServer())
        .post(`/proposals/${proposal.id}/quote`)
        .expect(400);
    });

    it('should return 404 for non-existent proposal', () => {
      return request(app.getHttpServer())
        .post('/proposals/00000000-0000-0000-0000-000000000000/quote')
        .expect(404);
    });
  });

  describe('Full workflow', () => {
    it('should complete DRAFT -> ASSESSED -> COMPLETED -> QUOTE_REQUESTED flow', async () => {
      // 1. Create proposal
      const createRes = await request(app.getHttpServer())
        .post('/proposals')
        .send({ name: 'Full Workflow Test' })
        .expect(201);

      const proposalId = createRes.body.id;

      // 2. Assess proposal
      const assessRes = await request(app.getHttpServer())
        .post(`/proposals/${proposalId}/assess`)
        .send({ summary: 'Full workflow test summary.' })
        .expect(200);

      expect(assessRes.body.questions).toHaveLength(5);
      expect(assessRes.body.timerStartedAt).toBeDefined();

      // 3. Answer questions
      const answerRes = await request(app.getHttpServer())
        .post(`/proposals/${proposalId}/answer`)
        .send({
          answers: ['$100k', '6 months', 'Web app', 'Enterprise', 'SOC2'],
        })
        .expect(200);

      expect(answerRes.body.pdfUrl).toBeDefined();

      // 4. Request quote
      const quoteRes = await request(app.getHttpServer())
        .post(`/proposals/${proposalId}/quote`)
        .expect(200);

      expect(quoteRes.body.status).toBe('QUOTE_REQUESTED');

      // 5. Verify final state in list
      const listRes = await request(app.getHttpServer())
        .get('/proposals')
        .expect(200);

      expect(listRes.body.proposals[0].status).toBe('QUOTE_REQUESTED');
    });
  });
});
