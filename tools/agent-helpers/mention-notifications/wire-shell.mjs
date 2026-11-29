import { sub } from "../forum-feedback/sub.mjs";
const dir = "apps/web/src/components/shell";
const shell = `${dir}/dss-application-shell.tsx`;
sub(shell, `  canAccessAdminDeck = false,
  pageTitle,
  breadcrumbs,
}: PropsWithChildren<{`, `  canAccessAdminDeck = false,
  unreadNotifications = 0,
  pageTitle,
  breadcrumbs,
}: PropsWithChildren<{`);
sub(shell, `  canAccessAdminDeck?: boolean;
  pageTitle?: TrustedPageTitle;`, `  canAccessAdminDeck?: boolean;
  unreadNotifications?: number;
  pageTitle?: TrustedPageTitle;`);
sub(shell, `            {viewer ? (
              <>
                <Button`, `            {viewer ? (
              <>
                <ShellNotificationsLink unread={unreadNotifications} />
                <Button`);
sub(shell, `import { isDrawerOpenForPath } from "./shell-drawer-state";`, `import { isDrawerOpenForPath } from "./shell-drawer-state";
import { ShellNotificationsLink } from "./shell-notifications-link";`);
const spec = `${dir}/session-application-shell.spec.tsx`;
sub(spec, `  admin: vi.fn(),
}));`, `  admin: vi.fn(),
  unread: vi.fn(),
}));

vi.mock("@/features/notifications/mention-data", () => ({
  loadUnreadMentionCount: mocks.unread,
}));`);
