import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class DocumentsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Get all documents for a proposal */
  async findByProposalId(proposalId: string) {
    return this.prisma.document.findMany({
      where: { proposalId },
    });
  }

  /** Count documents for a proposal */
  async countByProposalId(proposalId: string): Promise<number> {
    return this.prisma.document.count({
      where: { proposalId },
    });
  }
}
