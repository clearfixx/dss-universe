/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Profile Settings Frontend
 * 📄 File: apps/web/src/features/settings/profile-settings-view.spec.tsx
 *
 * 🎯 Purpose:
 * Verifies owner settings coverage for profile, privacy and active sessions.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { ProfileSettingsQuery } from "@/gql/graphql";

vi.mock("./birthday-actions", () => ({ saveBirthday: vi.fn() }));
vi.mock("@/features/forum/forum-signature-actions", () => ({
  saveOwnSignature: vi.fn(),
}));
vi.mock("../profile/profile-actions", () => ({
  beginViewerTwoFactorSetup: vi.fn(),
  changeViewerEmail: vi.fn(),
  changeViewerPassword: vi.fn(),
  deactivateViewerAccount: vi.fn(),
  disableViewerTwoFactor: vi.fn(),
  confirmViewerTwoFactorSetup: vi.fn(),
  removeViewerMedia: vi.fn(),
  revokeOtherSessions: vi.fn(),
  revokeSession: vi.fn(),
  updateViewerMedia: vi.fn(),
  updateNotificationSettings: vi.fn(),
  updatePrivacySettings: vi.fn(),
  updateProfileSettings: vi.fn(),
  requestViewerEmailVerification: vi.fn(),
}));

import { ProfileSettingsView } from "./profile-settings-view";

const settings: ProfileSettingsQuery = {
  viewer: {
    id: "user-1",
    username: "astro",
    displayName: "Astro DSS",
    email: "astro@example.com",
    emailVerifiedAt: null,
    bio: "Building the Universe.",
    location: "Kyiv",
    website: "https://dss.example",
    technologies: ["TypeScript"],
    interests: ["Architecture"],
    avatarUrl: null,
    coverUrl: null,
    createdAt: "2025-01-01T00:00:00.000Z",
    socialLinks: [],
  },
  viewerPrivacySettings: {
    profileVisibility: "PUBLIC",
    showLocation: true,
    showWebsite: true,
    showSocialLinks: true,
    showLastSeen: true,
    showOnlineStatus: true,
    allowFollowers: true,
    showFollows: true,
    allowWallPosts: true,
  },
  viewerProfileCompletion: {
    percentage: 75,
    completedCount: 6,
    totalCount: 8,
    isComplete: false,
    completedFields: ["BIO"],
    missingFields: ["AVATAR", "COVER"],
  },
  viewerSessions: [
    {
      id: "session-1",
      current: true,
      userAgent: "DSS Test Browser",
      ipAddress: "127.0.0.1",
      createdAt: "2026-07-28T12:00:00.000Z",
      expiresAt: "2026-08-28T12:00:00.000Z",
    },
  ],
  viewerNotificationPreferences: {
    emailLocale: "uk",
    inAppCategories: ["MENTIONS"],
    emailEnabled: true,
    emailCategories: ["MENTIONS"],
    digestFrequency: "WEEKLY",
  },
  viewerTwoFactorStatus: {
    enabled: false,
    recoveryCodesRemaining: 0,
  },
};

describe("ProfileSettingsView", () => {
  it("renders completion, owner controls and the current session", () => {
    render(<ProfileSettingsView settings={settings} />);

    expect(
      screen.getByRole("heading", { name: "Налаштування профілю" }),
    ).toBeInTheDocument();
    expect(screen.getByText("75%")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Заповнення профілю" })).toHaveAttribute("aria-valuenow", "75");
    expect(screen.getByRole("combobox", { name: "Видимість профілю" })).toHaveAttribute("data-slot", "native-select");
    const location = screen.getByRole("switch", { name: "Показувати локацію" });
    expect(location).toBeChecked();
    fireEvent.click(location);
    expect(location).not.toBeChecked();
    const form = location.closest("form");
    expect(form).not.toBeNull();
    expect(new FormData(form!).has("showLocation")).toBe(false);
    expect(new FormData(form!).get("profileVisibility")).toBe("PUBLIC");
    expect(screen.getAllByRole("button", { name: "Прибрати" })[0]).toHaveAttribute("formnovalidate");
    expect(screen.getByDisplayValue("Astro DSS")).toBeInTheDocument();
    expect(screen.getByText("DSS Test Browser")).toBeInTheDocument();
    expect(screen.getByText("Поточна")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Налаштувати 2FA" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Переглянути профіль" }),
    ).toHaveAttribute("href", "/profile/astro");
    expect(screen.getByRole("heading", { name: "Налаштування профілю" }).closest('[data-dss-design="kanagawa"]')).not.toBeNull();
  });
});

/**
 * Settings protect the astronaut; tests protect the settings.
 */
