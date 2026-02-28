import { Test, TestingModule } from '@nestjs/testing';
import {
  NotFoundException,
  BadRequestException,
  RequestTimeoutException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ProposalsService } from './proposals.service';
import { PrismaService } from '../prisma/prisma.service';
import { GeminiService } from '../gemini/gemini.service';
import { PdfService } from '../pdf/pdf.service';
import { HARDCODED_QUESTIONS } from '../common/constants/questions.constants';

describe('ProposalsService', () => {
  let service: ProposalsService;
  let prisma: Record<string, any>;
  let geminiService: { tellMagicBackpackStory: jest.Mock };
  let pdfService: { generateProposalPdf: jest.Mock };

  beforeEach(async () => {
    prisma = {
      proposal: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      document: {
        count: jest.fn(),
        createMany: jest.fn(),
        findMany: jest.fn(),
      },
      answer: {
        deleteMany: jest.fn(),
        createMany: jest.fn(),
      },
    };

    geminiService = {
      tellMagicBackpackStory: jest.fn(),
    };

    pdfService = {
      generateProposalPdf: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProposalsService,
        { provide: PrismaService, useValue: prisma },
        { provide: GeminiService, useValue: geminiService },
        { provide: PdfService, useValue: pdfService },
        {
          provide: ConfigService,
          useValue: {
            get: jest
              .fn()
              .mockImplementation((key: string, defaultVal: unknown) => {
                if (key === 'CONTEXT_TIMER_MINUTES') return 15;
                return defaultVal;
              }),
          },
        },
      ],
    }).compile();

    service = module.get<ProposalsService>(ProposalsService);
  });

  describe('findAll', () => {
    it('should return proposals sorted by updatedAt desc', async () => {
      const mockProposals = [
        {
          id: '1',
          name: 'Proposal 1',
          status: 'DRAFT',
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];
      prisma.proposal.findMany.mockResolvedValue(mockProposals);

      const result = await service.findAll();

      expect(result).toEqual({ proposals: mockProposals });
      expect(prisma.proposal.findMany).toHaveBeenCalledWith({
        orderBy: { updatedAt: 'desc' },
        select: {
          id: true,
          name: true,
          status: true,
          createdAt: true,
          updatedAt: true,
        },
      });
    });

    it('should return empty array when no proposals exist', async () => {
      prisma.proposal.findMany.mockResolvedValue([]);

      const result = await service.findAll();

      expect(result).toEqual({ proposals: [] });
    });
  });

  describe('create', () => {
    it('should create a proposal with DRAFT status', async () => {
      const created = {
        id: 'uuid-1',
        name: 'Test',
        status: 'DRAFT',
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      prisma.proposal.create.mockResolvedValue(created);

      const result = await service.create({ name: 'Test' });

      expect(result).toEqual(created);
      expect(prisma.proposal.create).toHaveBeenCalledWith({
        data: { name: 'Test' },
      });
    });
  });

  describe('uploadDocuments', () => {
    const mockProposal = {
      id: 'prop-1',
      name: 'Test',
      status: 'DRAFT',
    };

    it('should upload files and create document records', async () => {
      prisma.proposal.findUnique.mockResolvedValue(mockProposal);
      prisma.document.count.mockResolvedValue(0);
      prisma.document.createMany.mockResolvedValue({ count: 1 });
      prisma.document.findMany.mockResolvedValue([
        {
          id: 'doc-1',
          proposalId: 'prop-1',
          originalName: 'test.pdf',
          storageName: 'uuid.pdf',
          mimeType: 'application/pdf',
          size: 1024,
        },
      ]);

      const files = [
        {
          originalname: 'test.pdf',
          filename: 'uuid.pdf',
          mimetype: 'application/pdf',
          size: 1024,
        },
      ] as Express.Multer.File[];

      const result = await service.uploadDocuments('prop-1', files);

      expect(result.documents).toHaveLength(1);
      expect(prisma.document.createMany).toHaveBeenCalled();
    });

    it('should throw NotFoundException if proposal does not exist', async () => {
      prisma.proposal.findUnique.mockResolvedValue(null);

      await expect(
        service.uploadDocuments('nonexistent', [] as Express.Multer.File[]),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw BadRequestException if total documents exceed 10', async () => {
      prisma.proposal.findUnique.mockResolvedValue(mockProposal);
      prisma.document.count.mockResolvedValue(8);

      const files = Array(3).fill({
        originalname: 'test.pdf',
        filename: 'uuid.pdf',
        mimetype: 'application/pdf',
        size: 1024,
      }) as Express.Multer.File[];

      await expect(service.uploadDocuments('prop-1', files)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should allow uploading up to the remaining capacity', async () => {
      prisma.proposal.findUnique.mockResolvedValue(mockProposal);
      prisma.document.count.mockResolvedValue(8);
      prisma.document.createMany.mockResolvedValue({ count: 2 });
      prisma.document.findMany.mockResolvedValue([]);

      const files = Array(2).fill({
        originalname: 'test.pdf',
        filename: 'uuid.pdf',
        mimetype: 'application/pdf',
        size: 1024,
      }) as Express.Multer.File[];

      await expect(
        service.uploadDocuments('prop-1', files),
      ).resolves.toBeDefined();
    });
  });

  describe('assess', () => {
    const mockDraftProposal = {
      id: 'prop-1',
      name: 'Test',
      status: 'DRAFT',
      summary: null,
      timerStartedAt: null,
    };

    it('should call Gemini, update status to ASSESSED, return questions', async () => {
      prisma.proposal.findUnique.mockResolvedValue(mockDraftProposal);
      geminiService.tellMagicBackpackStory.mockResolvedValue(
        'A magic backpack story...',
      );
      prisma.proposal.update.mockResolvedValue({
        ...mockDraftProposal,
        status: 'ASSESSED',
      });

      const result = await service.assess('prop-1', {
        summary: 'Test summary',
      });

      expect(result.questions).toEqual(HARDCODED_QUESTIONS);
      expect(result.stub).toBe('A magic backpack story...');
      expect(result.timerStartedAt).toBeDefined();
      expect(geminiService.tellMagicBackpackStory).toHaveBeenCalled();
      expect(prisma.proposal.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'prop-1' },
          data: expect.objectContaining({ status: 'ASSESSED' }),
        }),
      );
    });

    it('should set timerStartedAt to current time', async () => {
      prisma.proposal.findUnique.mockResolvedValue(mockDraftProposal);
      geminiService.tellMagicBackpackStory.mockResolvedValue('story');
      prisma.proposal.update.mockResolvedValue({});

      const before = Date.now();
      const result = await service.assess('prop-1', {
        summary: 'Test summary',
      });
      const after = Date.now();

      const timerTime = new Date(result.timerStartedAt).getTime();
      expect(timerTime).toBeGreaterThanOrEqual(before);
      expect(timerTime).toBeLessThanOrEqual(after);
    });

    it('should allow re-assessment of ASSESSED proposal (reset timer)', async () => {
      const assessedProposal = {
        ...mockDraftProposal,
        status: 'ASSESSED',
        timerStartedAt: new Date(),
      };
      prisma.proposal.findUnique.mockResolvedValue(assessedProposal);
      geminiService.tellMagicBackpackStory.mockResolvedValue('story');
      prisma.proposal.update.mockResolvedValue({});

      await expect(
        service.assess('prop-1', { summary: 'Updated summary' }),
      ).resolves.toBeDefined();
    });

    it('should allow re-assessment of COMPLETED proposal', async () => {
      const completedProposal = {
        ...mockDraftProposal,
        status: 'COMPLETED',
      };
      prisma.proposal.findUnique.mockResolvedValue(completedProposal);
      geminiService.tellMagicBackpackStory.mockResolvedValue('story');
      prisma.proposal.update.mockResolvedValue({});

      await expect(
        service.assess('prop-1', { summary: 'New summary' }),
      ).resolves.toBeDefined();
    });

    it('should throw BadRequestException for QUOTE_REQUESTED proposal', async () => {
      const quoteRequestedProposal = {
        ...mockDraftProposal,
        status: 'QUOTE_REQUESTED',
      };
      prisma.proposal.findUnique.mockResolvedValue(quoteRequestedProposal);

      await expect(
        service.assess('prop-1', { summary: 'Summary' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw NotFoundException if proposal does not exist', async () => {
      prisma.proposal.findUnique.mockResolvedValue(null);

      await expect(
        service.assess('nonexistent', { summary: 'Summary' }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('answer', () => {
    const mockAssessedProposal = {
      id: 'prop-1',
      name: 'Test',
      status: 'ASSESSED',
      summary: 'Test summary',
      timerStartedAt: new Date(), // Timer just started
    };

    it('should validate timer and generate PDF on success', async () => {
      prisma.proposal.findUnique.mockResolvedValue(mockAssessedProposal);
      prisma.answer.deleteMany.mockResolvedValue({});
      prisma.answer.createMany.mockResolvedValue({ count: 1 });
      pdfService.generateProposalPdf.mockResolvedValue(
        'http://localhost:3001/pdfs/test.pdf',
      );
      prisma.proposal.update.mockResolvedValue({});

      const result = await service.answer('prop-1', { answers: ['Answer 1'] });

      expect(result.pdfUrl).toBe('http://localhost:3001/pdfs/test.pdf');
      expect(pdfService.generateProposalPdf).toHaveBeenCalled();
      expect(prisma.proposal.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: 'COMPLETED' }),
        }),
      );
    });

    it('should throw BadRequestException if status is not ASSESSED', async () => {
      const draftProposal = { ...mockAssessedProposal, status: 'DRAFT' };
      prisma.proposal.findUnique.mockResolvedValue(draftProposal);

      await expect(
        service.answer('prop-1', { answers: ['A1'] }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw RequestTimeoutException if timer expired', async () => {
      const expiredProposal = {
        ...mockAssessedProposal,
        timerStartedAt: new Date(Date.now() - 16 * 60 * 1000), // 16 minutes ago
      };
      prisma.proposal.findUnique.mockResolvedValue(expiredProposal);

      await expect(
        service.answer('prop-1', { answers: ['A1'] }),
      ).rejects.toThrow(RequestTimeoutException);
    });

    it('should throw RequestTimeoutException with correct message', async () => {
      const expiredProposal = {
        ...mockAssessedProposal,
        timerStartedAt: new Date(Date.now() - 20 * 60 * 1000),
      };
      prisma.proposal.findUnique.mockResolvedValue(expiredProposal);

      await expect(
        service.answer('prop-1', { answers: ['A1'] }),
      ).rejects.toThrow(
        'The assessment context has expired. Please re-assess the proposal.',
      );
    });

    it('should pair answers with hardcoded questions', async () => {
      prisma.proposal.findUnique.mockResolvedValue(mockAssessedProposal);
      prisma.answer.deleteMany.mockResolvedValue({});
      prisma.answer.createMany.mockResolvedValue({ count: 5 });
      pdfService.generateProposalPdf.mockResolvedValue('url');
      prisma.proposal.update.mockResolvedValue({});

      await service.answer('prop-1', {
        answers: ['A1', 'A2', 'A3', 'A4', 'A5'],
      });

      expect(prisma.answer.createMany).toHaveBeenCalledWith({
        data: expect.arrayContaining([
          expect.objectContaining({
            question: HARDCODED_QUESTIONS[0],
            answer: 'A1',
          }),
        ]),
      });
    });

    it('should delete previous answers before creating new ones', async () => {
      prisma.proposal.findUnique.mockResolvedValue(mockAssessedProposal);
      prisma.answer.deleteMany.mockResolvedValue({});
      prisma.answer.createMany.mockResolvedValue({ count: 1 });
      pdfService.generateProposalPdf.mockResolvedValue('url');
      prisma.proposal.update.mockResolvedValue({});

      await service.answer('prop-1', { answers: ['A1'] });

      const deleteCall = prisma.answer.deleteMany.mock.invocationCallOrder[0];
      const createCall = prisma.answer.createMany.mock.invocationCallOrder[0];
      expect(deleteCall).toBeLessThan(createCall);
    });

    it('should throw NotFoundException if proposal does not exist', async () => {
      prisma.proposal.findUnique.mockResolvedValue(null);

      await expect(
        service.answer('nonexistent', { answers: ['A1'] }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('requestQuote', () => {
    const mockCompletedProposal = {
      id: 'prop-1',
      name: 'Test',
      status: 'COMPLETED',
    };

    it('should transition to QUOTE_REQUESTED and record timestamp', async () => {
      const now = new Date();
      prisma.proposal.findUnique.mockResolvedValue(mockCompletedProposal);
      prisma.proposal.update.mockResolvedValue({
        id: 'prop-1',
        status: 'QUOTE_REQUESTED',
        quoteRequestedAt: now,
      });

      const result = await service.requestQuote('prop-1');

      expect(result.id).toBe('prop-1');
      expect(result.status).toBe('QUOTE_REQUESTED');
      expect(result.quoteRequestedAt).toBeDefined();
    });

    it('should throw BadRequestException if status is not COMPLETED', async () => {
      const draftProposal = { ...mockCompletedProposal, status: 'DRAFT' };
      prisma.proposal.findUnique.mockResolvedValue(draftProposal);

      await expect(service.requestQuote('prop-1')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw NotFoundException if proposal does not exist', async () => {
      prisma.proposal.findUnique.mockResolvedValue(null);

      await expect(service.requestQuote('nonexistent')).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
