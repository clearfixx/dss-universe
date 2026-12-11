import {
  Controller,
  Get,
  Injectable,
  NotFoundException,
  Param,
  Req,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import type { Request, Response } from 'express';
import type { AuthenticatedUser } from '@api/core/auth';
import { ResearchLabDelivery } from '../infrastructure/research-lab-delivery';
import { ResearchLabService } from '../infrastructure/prisma-research-lab-workflow';

const INLINE_TYPES = new Set(['image/webp', 'image/png', 'image/jpeg']);

@Injectable()
class OptionalResearchHttpJwtGuard extends AuthGuard('jwt') {
  handleRequest<TUser>(error: unknown, user: TUser): TUser | undefined {
    return error ? undefined : user;
  }
}

@Controller('research-lab/pages')
export class ResearchLabFilesController {
  constructor(
    private readonly delivery: ResearchLabDelivery,
    private readonly workflow: ResearchLabService,
  ) {}

  @Get(':pageId/revisions/:revisionId/files/:mediaId')
  @UseGuards(AuthGuard('jwt'))
  async reviewFile(
    @Req() request: Request & { user?: AuthenticatedUser },
    @Param('pageId') pageId: string,
    @Param('revisionId') revisionId: string,
    @Param('mediaId') mediaId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const actorId = request.user?.id;
    if (!actorId) throw new NotFoundException('File not found.');
    const file = await this.workflow.reviewFile(
      actorId,
      pageId,
      revisionId,
      mediaId,
    );
    if (!file) throw new NotFoundException('File not found.');
    return this.stream(file, response);
  }

  @Get(':pageId/files/:mediaId')
  @UseGuards(OptionalResearchHttpJwtGuard)
  async file(
    @Req() request: Request & { user?: AuthenticatedUser },
    @Param('pageId') pageId: string,
    @Param('mediaId') mediaId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const file = await this.delivery.publishedFile(
      request.user?.id ?? null,
      pageId,
      mediaId,
    );
    if (!file) throw new NotFoundException('File not found.');
    return this.stream(file, response);
  }

  private stream(
    file: {
      content: Buffer;
      mimeType: string;
      checksum: string;
      filename: string;
    },
    response: Response,
  ): StreamableFile {
    response.type(file.mimeType);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('ETag', `"${file.checksum}"`);
    if (!INLINE_TYPES.has(file.mimeType)) {
      response.setHeader(
        'Content-Disposition',
        `attachment; filename*=UTF-8''${encodeURIComponent(file.filename)}`,
      );
    }
    return new StreamableFile(file.content);
  }
}
