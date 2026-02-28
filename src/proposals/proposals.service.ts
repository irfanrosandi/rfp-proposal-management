import {
  Injectable,
  NotFoundException,
  BadRequestException,
  RequestTimeoutException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ProposalStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { GeminiService } from '../gemini/gemini.service';
import { PdfService } from '../pdf/pdf.service';
import { CreateProposalDto } from './dto/create-proposal.dto';
import { AssessProposalDto } from './dto/assess-proposal.dto';
import { AnswerQuestionsDto } from './dto/answer-questions.dto';
import { HARDCODED_QUESTIONS } from '../common/constants/questions.constants';
import { MAX_DOCUMENTS_PER_PROPOSAL } from '../common/validators/file-validation.util';

@Injectable()
export class ProposalsService {
  private readonly logger = new Logger(ProposalsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly geminiService: GeminiService,
    private readonly pdfService: PdfService,
  ) {}

  /** List all proposals sorted by updatedAt descending */
  async findAll() {
    const proposals = await this.prisma.proposal.findMany({
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        name: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    return { proposals };
  }

  /** Create a new proposal with DRAFT status */
  async create(dto: CreateProposalDto) {
    return this.prisma.proposal.create({
      data: { name: dto.name },
    });
  }

  /** Upload documents to a proposal with cumulative count validation */
  async uploadDocuments(proposalId: string, files: Express.Multer.File[]) {
    await this.findProposalOrThrow(proposalId);

    const existingCount = await this.prisma.document.count({
      where: { proposalId },
    });

    if (existingCount + files.length > MAX_DOCUMENTS_PER_PROPOSAL) {
      throw new BadRequestException(
        `Cannot upload ${files.length} file(s). Proposal already has ${existingCount} document(s). Maximum is ${MAX_DOCUMENTS_PER_PROPOSAL}.`,
      );
    }

    const documentData = files.map((file) => ({
      proposalId,
      originalName: file.originalname,
      storageName: file.filename,
      mimeType: file.mimetype,
      size: file.size,
    }));

    await this.prisma.document.createMany({ data: documentData });

    const documents = await this.prisma.document.findMany({
      where: { proposalId },
    });

    return { documents };
  }

  /** Assess proposal: call Gemini, store summary, start timer, return questions */
  async assess(proposalId: string, dto: AssessProposalDto) {
    const proposal = await this.findProposalOrThrow(proposalId);

    if (proposal.status === ProposalStatus.QUOTE_REQUESTED) {
      throw new BadRequestException(
        'Cannot assess a proposal that has already been quote-requested',
      );
    }

    const geminiStory = await this.geminiService.tellMagicBackpackStory();
    this.logger.log(
      `Gemini response received: ${geminiStory.substring(0, 200)}...`,
    );

    const now = new Date();
    await this.prisma.proposal.update({
      where: { id: proposalId },
      data: {
        status: ProposalStatus.ASSESSED,
        summary: dto.summary,
        timerStartedAt: now,
      },
    });

    return {
      questions: HARDCODED_QUESTIONS,
      stub: geminiStory,
      timerStartedAt: now.toISOString(),
    };
  }

  /** Answer questions: validate timer, generate PDF, transition to COMPLETED */
  async answer(proposalId: string, dto: AnswerQuestionsDto) {
    const proposal = await this.findProposalOrThrow(proposalId);

    if (proposal.status !== ProposalStatus.ASSESSED) {
      throw new BadRequestException(
        'Proposal must be in ASSESSED status to answer questions',
      );
    }

    this.validateTimer(proposal.timerStartedAt);

    const answerData = dto.answers.map((answer, index) => ({
      proposalId,
      question: HARDCODED_QUESTIONS[Number(index)] ?? `Question ${index + 1}`, // nosemgrep: gitlab.eslint.detect-object-injection
      answer,
    }));

    await this.prisma.answer.deleteMany({ where: { proposalId } });
    await this.prisma.answer.createMany({ data: answerData });

    const pdfUrl = await this.pdfService.generateProposalPdf(
      proposal.id,
      proposal.name,
      proposal.summary || '',
      answerData.map((a) => ({ question: a.question, answer: a.answer })),
    );

    await this.prisma.proposal.update({
      where: { id: proposalId },
      data: {
        status: ProposalStatus.COMPLETED,
        pdfUrl,
      },
    });

    return { pdfUrl };
  }

  /** Request quote: transition COMPLETED to QUOTE_REQUESTED */
  async requestQuote(proposalId: string) {
    const proposal = await this.findProposalOrThrow(proposalId);

    if (proposal.status !== ProposalStatus.COMPLETED) {
      throw new BadRequestException(
        'Proposal must be in COMPLETED status to request a quote',
      );
    }

    const now = new Date();
    const updated = await this.prisma.proposal.update({
      where: { id: proposalId },
      data: {
        status: ProposalStatus.QUOTE_REQUESTED,
        quoteRequestedAt: now,
      },
    });

    return {
      id: updated.id,
      status: updated.status,
      quoteRequestedAt: updated.quoteRequestedAt!.toISOString(),
    };
  }

  private async findProposalOrThrow(id: string) {
    const proposal = await this.prisma.proposal.findUnique({ where: { id } });
    if (!proposal) {
      throw new NotFoundException(`Proposal with ID "${id}" not found`);
    }
    return proposal;
  }

  private validateTimer(timerStartedAt: Date | null) {
    if (!timerStartedAt) {
      throw new BadRequestException('Proposal has not been assessed yet');
    }

    const timerMinutes = this.configService.get<number>(
      'CONTEXT_TIMER_MINUTES',
      15,
    );
    const elapsed = Date.now() - timerStartedAt.getTime();
    const allowed = timerMinutes * 60 * 1000;

    if (elapsed > allowed) {
      throw new RequestTimeoutException(
        'The assessment context has expired. Please re-assess the proposal.',
      );
    }
  }
}
