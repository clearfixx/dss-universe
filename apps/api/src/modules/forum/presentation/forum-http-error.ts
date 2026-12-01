/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/src/modules/forum/presentation/forum-http-error.ts
 *
 * 🎯 Purpose:
 * Translates a Forum command error into the transport error resolvers throw.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';

import { ForumCommandError } from '../domain/errors/forum-command.error';

export function forumHttpError(error: unknown): unknown {
  if (!(error instanceof ForumCommandError)) return error;
  switch (error.code) {
    case 'ACCESS_DENIED':
      return new ForbiddenException(error.message);
    case 'NOT_FOUND':
      return new NotFoundException(error.message);
    case 'CONFLICT':
      return new ConflictException(error.message);
    default:
      return new BadRequestException(error.message);
  }
}
