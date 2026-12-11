/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Localization Contracts
 * 📄 File: packages/localization/src/system-messages.ts
 *
 * 🎯 Purpose:
 * Bundled Ukrainian system messages: the fallback and the source of
 * system keys for synchronization.
 *
 * ⚠️ Important:
 * Every bundled message must be valid ICU without markup. The test suite
 * enforces this so a defect fails in CI, not at runtime.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import messages from './messages/uk.json';

export const SYSTEM_MESSAGES_UK: Readonly<Record<string, string>> = messages;
