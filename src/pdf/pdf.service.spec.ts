import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { existsSync, mkdirSync, rmSync } from 'fs';
import { join } from 'path';
import { PdfService } from './pdf.service';

describe('PdfService', () => {
  let service: PdfService;
  const testPdfPath = join(__dirname, '../../test-pdfs');

  beforeAll(() => {
    if (!existsSync(testPdfPath)) {
      mkdirSync(testPdfPath, { recursive: true });
    }
  });

  afterAll(() => {
    if (existsSync(testPdfPath)) {
      rmSync(testPdfPath, { recursive: true, force: true });
    }
  });

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PdfService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn().mockImplementation((key: string) => {
              if (key === 'PDF_STORAGE_PATH') return testPdfPath;
              if (key === 'APP_URL') return 'http://localhost:3001';
              return undefined;
            }),
          },
        },
      ],
    }).compile();

    service = module.get<PdfService>(PdfService);
  });

  it('should generate a PDF file at the configured path', async () => {
    const pdfUrl = await service.generateProposalPdf(
      'test-proposal-id',
      'Test Proposal',
      'This is a test summary for the proposal.',
      [
        { question: 'What is the budget?', answer: '$50,000' },
        { question: 'What is the timeline?', answer: '3 months' },
      ],
    );

    expect(pdfUrl).toBeDefined();
    expect(pdfUrl).toContain('http://localhost:3001/pdfs/test-proposal-id-');
    expect(pdfUrl).toMatch(/\.pdf$/);

    const filename = pdfUrl.split('/pdfs/')[1];
    const filePath = join(testPdfPath, filename);
    expect(existsSync(filePath)).toBe(true);
  });

  it('should return a URL in the format {APP_URL}/pdfs/{filename}', async () => {
    const pdfUrl = await service.generateProposalPdf(
      'another-id',
      'Another Proposal',
      'Summary text',
      [{ question: 'Q1', answer: 'A1' }],
    );

    expect(pdfUrl).toMatch(
      /^http:\/\/localhost:3001\/pdfs\/another-id-\d+\.pdf$/,
    );
  });

  it('should handle empty summary gracefully', async () => {
    const pdfUrl = await service.generateProposalPdf(
      'empty-summary-id',
      'Empty Summary Proposal',
      '',
      [{ question: 'Q1', answer: 'A1' }],
    );

    expect(pdfUrl).toBeDefined();
  });

  it('should handle empty Q&A array gracefully', async () => {
    const pdfUrl = await service.generateProposalPdf(
      'no-qa-id',
      'No Q&A Proposal',
      'Summary',
      [],
    );

    expect(pdfUrl).toBeDefined();
  });
});
