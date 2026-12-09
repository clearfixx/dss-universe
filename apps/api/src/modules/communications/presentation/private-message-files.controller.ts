/**
 * ===============================================================
 * DSS Universe
 * Module: Communications HTTP
 * Purpose: Delivers private message attachments after current membership checks.
 * Boundary: A Media ID or stale link alone never grants download access.
 * ===============================================================
 */
import { Controller, Get, Param, Res, StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import {
  AuthUser,
  Authenticated,
  type AuthenticatedUser,
} from '@api/core/auth';
import { PrivateCommunicationsService } from '../application/private-communications.service';

@Controller('communications/messages')
export class PrivateMessageFilesController {
  constructor(private readonly communications: PrivateCommunicationsService) {}

  @Get(':messageId/attachments/:mediaId')
  @Authenticated()
  async download(
    @AuthUser() viewer: AuthenticatedUser,
    @Param('messageId') messageId: string,
    @Param('mediaId') mediaId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const file = await this.communications.attachment(
      viewer.id,
      messageId,
      mediaId,
    );
    response.type(file.mimeType);
    response.setHeader('ETag', `"${file.checksum}"`);
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader(
      'Content-Disposition',
      `attachment; filename*=UTF-8''${encodeURIComponent(file.filename)}`,
    );
    return new StreamableFile(file.content);
  }
}
