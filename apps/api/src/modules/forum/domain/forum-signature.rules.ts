/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/src/modules/forum/domain/forum-signature.rules.ts
 *
 * 🎯 Purpose:
 * Rules of the forum signature (owner 2026-11-30).
 *
 * ⚠️ Important:
 * A signature is short plain text. Only administrators and supermoderators
 * ban it, nobody bans their own, and a supermoderator cannot ban staff of
 * equal or higher rank.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { ForumCommandError } from './errors/forum-command.error';

export const SIGNATURE_MAX_LENGTH = 200;
export const SIGNATURE_MAX_LINES = 3;

/** Trimmed text without empty lines, or an empty string to remove it. */
export function normalizeSignature(value: string): string {
  const lines = value
    .replace(/\r/g, '')
    // Control and direction-override characters have no place in a signature.
    .replace(/[^\P{Cc}\n]|[‪-‮⁦-⁩]/gu, '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length > SIGNATURE_MAX_LINES) {
    throw new ForumCommandError(
      'INVALID_INPUT',
      `A signature has at most ${SIGNATURE_MAX_LINES} lines.`,
    );
  }
  const text = lines.join('\n');
  if (text.length > SIGNATURE_MAX_LENGTH) {
    throw new ForumCommandError(
      'INVALID_INPUT',
      `A signature has at most ${SIGNATURE_MAX_LENGTH} characters.`,
    );
  }
  return text;
}

export type SignatureAuthority = {
  id: string;
  administrator: boolean;
  supermoderator: boolean;
};

export function canBanSignature(
  actor: SignatureAuthority,
  target: SignatureAuthority,
): boolean {
  if (actor.id === target.id) return false;
  if (actor.administrator) return true;
  return (
    actor.supermoderator && !target.administrator && !target.supermoderator
  );
}
