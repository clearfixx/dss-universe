/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 🛡️ Module: Authorization
 * 📄 File: permission.registry.ts
 *
 * 🎯 Purpose:
 * Defines the central permission registry for DSS Universe.
 *
 * 🧠 Responsibilities:
 * • stores all known backend permission keys;
 * • provides labels and descriptions for seeded permissions;
 * • exposes typed permission helpers for guards, seeds, and controllers.
 *
 * 🏗️ Architecture:
 * Authorization registry.
 *
 * Permission Registry
 *   ↓
 * Seed
 *   ↓
 * Database
 *   ↓
 * JWT effective permissions
 *   ↓
 * PermissionsGuard
 *
 * ⚠️ Important:
 * Permission is not a role.
 * Permission is the concrete action backend allows or denies.
 *
 * 💡 Notes:
 * Role = rank.
 * Permission = real key to the door. 🔑
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

export const PERMISSIONS = {
  UsersRead: {
    key: 'users.read',
    label: 'Read users',
    description: 'Allows viewing user accounts.',
  },
  UsersCreate: {
    key: 'users.create',
    label: 'Create users',
    description: 'Allows creating user accounts.',
  },
  UsersUpdate: {
    key: 'users.update',
    label: 'Update users',
    description: 'Allows updating user accounts.',
  },
  UsersDelete: {
    key: 'users.delete',
    label: 'Delete users',
    description: 'Allows deleting user accounts.',
  },
  UsersBan: {
    key: 'users.ban',
    label: 'Ban users',
    description: 'Allows banning or restricting user accounts.',
  },
  UsersAccountsManage: {
    key: 'users.accounts.manage',
    label: 'Manage user accounts',
    description:
      'Allows administrators to edit account profiles and status and to read the account audit log.',
  },

  MediaRestrictedRead: {
    key: 'media.restricted.read',
    label: 'Read restricted media',
    description: 'Allows access to restricted media owned by other users.',
  },
  MediaQuarantineManage: {
    key: 'media.quarantine.manage',
    label: 'Manage media quarantine',
    description:
      'Allows reviewing, rescanning, and rejecting quarantined media.',
  },
  MediaLibraryRead: {
    key: 'media.library.read',
    label: 'Read Media Library',
    description: 'Allows browsing Media Library records and storage metrics.',
  },
  MediaJobsManage: {
    key: 'media.jobs.manage',
    label: 'Manage media jobs',
    description: 'Allows retrying failed Media processing jobs.',
  },

  ReputationReverse: {
    key: 'reputation.reverse',
    label: 'Reverse reputation',
    description: 'Allows reversing direct reputation entries.',
  },
  ReputationSettingsManage: {
    key: 'reputation.settings.manage',
    label: 'Manage reputation settings',
    description: 'Allows updating Reputation policy settings.',
  },
  CommunityPointsReverse: {
    key: 'community-points.reverse',
    label: 'Reverse Community Points',
    description: 'Allows appending compensating Community Points reversals.',
  },
  CommunityPointsSettingsManage: {
    key: 'community-points.settings.manage',
    label: 'Manage Community Points settings',
    description:
      'Allows updating Community Points rules and anti-abuse limits.',
  },
  LevelsSettingsManage: {
    key: 'levels.settings.manage',
    label: 'Manage level settings',
    description:
      'Allows creating and updating Community Points level thresholds.',
  },
  CustomTitlesManage: {
    key: 'custom-titles.manage',
    label: 'Manage custom titles',
    description:
      'Allows creating, updating, granting, and revoking custom titles.',
  },
  CustomTitlesSettingsManage: {
    key: 'custom-titles.settings.manage',
    label: 'Manage custom title settings',
    description: 'Allows updating custom title selection policy.',
  },
  MissionsManage: {
    key: 'missions.manage',
    label: 'Manage community missions',
    description: 'Allows creating, updating and removing community missions.',
  },
  EventsManage: {
    key: 'events.manage',
    label: 'Manage community events',
    description: 'Allows creating, updating and removing community events.',
  },
  AchievementsManage: {
    key: 'achievements.manage',
    label: 'Manage achievements',
    description:
      'Allows managing achievement definitions, rules, awards, and rollbacks.',
  },

  ContentReportsReview: {
    key: 'content-reports.review',
    label: 'Review content reports',
    description: 'Allows reviewing and resolving reports about public content.',
  },
  PrivateMessageReportsView: {
    key: 'communications.reports.view',
    label: 'Review private message reports',
    description:
      'Allows audited access to the message attached to a private report.',
  },
  PrivateMessagesPurge: {
    key: 'communications.messages.purge',
    label: 'Purge private messages',
    description:
      'Allows audited removal of private message content and attachments.',
  },
  ModerationAnnotationsManage: {
    key: 'moderation-annotations.manage',
    label: 'Manage moderation annotations',
    description: 'Allows publishing and revoking moderation annotations.',
  },
  ModerationSanctionsView: {
    key: 'moderation.sanctions.view',
    label: 'View sanction journals',
    description: "Allows reading any user's private sanctions journal.",
  },
  ModerationWarningsIssue: {
    key: 'moderation.warnings.issue',
    label: 'Issue verbal warnings',
    description: 'Allows issuing expiring verbal warnings.',
  },
  ModerationReadOnlyIssue: {
    key: 'moderation.read-only.issue',
    label: 'Issue read-only sanctions',
    description: 'Allows issuing temporary read-only sanctions.',
  },
  ModerationSanctionsRevoke: {
    key: 'moderation.sanctions.revoke',
    label: 'Revoke sanctions',
    description: 'Allows revoking active sanctions with a recorded reason.',
  },
  ModerationSanctionsStaff: {
    key: 'moderation.sanctions.staff',
    label: 'Sanction staff',
    description: 'Allows sanctioning users who can issue sanctions themselves.',
  },
  ModerationPolicyManage: {
    key: 'moderation.policy.manage',
    label: 'Manage sanction policy',
    description: 'Allows changing warning lifetime and escalation thresholds.',
  },
  CmsPagesManage: {
    key: 'cms.pages.manage',
    label: 'Manage static pages',
    description: 'Allows creating, editing and publishing static pages.',
  },
  LocalizationLanguagesManage: {
    key: 'localization.languages.manage',
    label: 'Manage interface languages',
    description: 'Allows adding interface languages and changing their status.',
  },
  LocalizationKeysManage: {
    key: 'localization.keys.manage',
    label: 'Manage localization keys',
    description:
      'Allows reading and changing localization keys and running system key synchronization.',
  },
  LocalizationHistoryRead: {
    key: 'localization.history.read',
    label: 'Read translation history',
    description:
      'Allows reading previous and new values of interface translations.',
  },
  LocalizationTranslationsManage: {
    key: 'localization.translations.manage',
    label: 'Manage translations',
    description: 'Allows saving and removing interface translations.',
  },
  ModerationBansManage: {
    key: 'moderation.bans.manage',
    label: 'Manage permanent bans',
    description: 'Allows banning accounts permanently and lifting bans.',
  },
  ModerationRulesManage: {
    key: 'moderation.rules.manage',
    label: 'Manage community rules',
    description: 'Allows editing the numbered community rules catalogue.',
  },
  ForumStructureManage: {
    key: 'forum.structure.manage',
    label: 'Manage forum structure',
    description:
      'Allows managing forum categories, forums, subforums and category visibility; holders see every category.',
  },
  ForumModeratorsAssign: {
    key: 'forum.moderators.assign',
    label: 'Assign forum moderators',
    description: 'Allows assigning and revoking category moderators.',
  },
  ForumContentPurge: {
    key: 'forum.content.purge',
    label: 'Purge forum content',
    description:
      'Allows physically erasing forum post content for legal, security or privacy reasons.',
  },
  ForumModerateAll: {
    key: 'forum.moderate.all',
    label: 'Moderate every forum category',
    description:
      'Supermoderator scope: moderation authority in every forum category.',
  },
  ForumNetworkView: {
    key: 'forum.network.view',
    label: 'View forum post network data',
    description:
      'Allows staff to see the IP address and User-Agent a forum post was written from; every access is audited.',
  },
  ForumNetworkDelete: {
    key: 'forum.network.delete',
    label: 'Delete forum post network data',
    description:
      'Allows manually erasing the stored IP address and User-Agent of a forum post.',
  },
  ContentGatesConfigure: {
    key: 'content-gates.configure',
    label: 'Configure Content Gates',
    description: 'Allows creating reusable hidden-content access policies.',
  },
  AiEditorUse: {
    key: 'ai.editor.use',
    label: 'Use AI Editor assistance',
    description: 'Allows requesting human-confirmed AI Editor suggestions.',
  },
  ResearchLabModerate: {
    key: 'research-lab.moderate',
    label: 'Moderate Research Lab',
    description:
      'Allows changing Research Lab audience and interaction settings, and tombstoning pages.',
  },
  ResearchLabOrganize: {
    key: 'research-lab.organize',
    label: 'Organize Research Lab',
    description: 'Allows managing Research Lab categories and navigation.',
  },
  NewsReview: {
    key: 'news.review',
    label: 'Review News',
    description: 'Allows requesting changes and approving News submissions.',
  },
  NewsPublish: {
    key: 'news.publish',
    label: 'Publish News',
    description: 'Allows publishing an approved News revision.',
  },
  NewsTaxonomyManage: {
    key: 'news.taxonomy.manage',
    label: 'Manage News taxonomy',
    description: 'Allows managing News categories, tags, and typed fields.',
  },
  NewsSettingsManage: {
    key: 'news.settings.manage',
    label: 'Manage News settings',
    description: 'Allows changing News and News-comment presentation policy.',
  },
  NewsLinksManage: {
    key: 'news.links.manage',
    label: 'Manage News links',
    description: 'Allows managing explicit SEO links between News articles.',
  },
  NewsPinsManage: {
    key: 'news.pins.manage',
    label: 'Manage pinned News',
    description: 'Allows pinning published News globally or within a category.',
  },

  RolesRead: {
    key: 'roles.read',
    label: 'Read roles',
    description: 'Allows viewing roles.',
  },
  RolesCreate: {
    key: 'roles.create',
    label: 'Create roles',
    description: 'Allows creating roles.',
  },
  RolesUpdate: {
    key: 'roles.update',
    label: 'Update roles',
    description: 'Allows updating roles.',
  },
  RolesDelete: {
    key: 'roles.delete',
    label: 'Delete roles',
    description: 'Allows deleting roles.',
  },

  PermissionsRead: {
    key: 'permissions.read',
    label: 'Read permissions',
    description: 'Allows viewing permissions.',
  },
  PermissionsManage: {
    key: 'permissions.manage',
    label: 'Manage permissions',
    description: 'Allows managing permission assignments.',
  },

  AdminCommandDeckAccess: {
    key: 'admin.command-deck.access',
    label: 'Access administrative Command Deck',
    description: 'Allows opening the protected administrator dashboard.',
  },
  SystemSettingsRead: {
    key: 'system.settings.read',
    label: 'Read system settings',
    description: 'Allows viewing system settings.',
  },
  SystemSettingsUpdate: {
    key: 'system.settings.update',
    label: 'Update system settings',
    description: 'Allows updating system settings.',
  },
} as const;

export type PermissionName = keyof typeof PERMISSIONS;

export type PermissionKey =
  (typeof PERMISSIONS)[keyof typeof PERMISSIONS]['key'];

export const Permission = Object.fromEntries(
  Object.entries(PERMISSIONS).map(([name, permission]) => [
    name,
    permission.key,
  ]),
) as Record<PermissionName, PermissionKey>;

export const PERMISSION_LIST = Object.values(PERMISSIONS);
