"use client";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/features/command-deck/user-account-security.tsx
 *
 * 🎯 Purpose:
 * Command Deck › account security: login email, a new password (entered
 * twice), the login-lock and 2FA state, and the active sessions.
 *
 * ⚠️ Important:
 * The password hash is never shown or sent back. Both password fields stay
 * in the browser; only the confirmed new password is sent to the API.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";

import { field } from "./community-hub-admin-kit";
import { changeUserEmail, setUserPassword } from "./user-admin-actions";

export type AccountSecurityView = Readonly<{
  userId: string;
  email: string;
  emailVerifiedLabel: string | null;
  loginFailedAttempts: number;
  loginLockedLabel: string | null;
  deactivatedLabel: string | null;
  twoFactorEnabled: boolean;
  followerCount: number;
  followingCount: number;
  authVersion: number;
  updatedLabel: string;
  sessions: readonly Readonly<{
    id: string;
    ipAddress: string | null;
    userAgent: string | null;
    createdLabel: string;
    expiresLabel: string;
  }>[];
}>;

const MIN_PASSWORD_LENGTH = 8;

export function UserAccountSecurity({ account }: { account: AccountSecurityView }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const [email, setEmail] = useState(account.email);
  const [password, setPassword] = useState("");
  const [passwordRepeat, setPasswordRepeat] = useState("");

  const emailChanged = email.trim().toLowerCase() !== account.email.toLowerCase();
  const passwordTooShort = password.length > 0 && password.length < MIN_PASSWORD_LENGTH;
  const passwordMismatch = passwordRepeat.length > 0 && password !== passwordRepeat;
  const passwordReady =
    password.length >= MIN_PASSWORD_LENGTH && password === passwordRepeat;

  function saveEmail() {
    setError(null);
    setSaved(null);
    start(async () => {
      const result = await changeUserEmail(account.userId, email.trim());
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      setSaved("Email змінено. Сеанси завершено.");
      router.refresh();
    });
  }

  function savePassword() {
    setError(null);
    setSaved(null);
    start(async () => {
      const result = await setUserPassword(account.userId, password);
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      setPassword("");
      setPasswordRepeat("");
      setSaved("Пароль змінено. Сеанси завершено.");
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <section className="space-y-4 rounded-card border border-border bg-card p-4">
        <h2 className="font-semibold">Email для входу</h2>
        <label className="block max-w-md space-y-1 text-sm">
          <span>Email</span>
          <input
            type="email"
            className={field}
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <p className="text-xs text-muted-foreground">
          Підтвердження: {account.emailVerifiedLabel ?? "не підтверджено"}.
          Зміна email завершує всі сеанси користувача.
        </p>
        <div className="flex justify-end">
          <Button
            type="button"
            disabled={pending || !emailChanged || email.trim().length === 0}
            onClick={saveEmail}
          >
            Змінити email
          </Button>
        </div>
      </section>

      <section className="space-y-4 rounded-card border border-border bg-card p-4">
        <h2 className="font-semibold">Зміна пароля</h2>
        <div className="grid max-w-2xl gap-4 md:grid-cols-2">
          <label className="block space-y-1 text-sm">
            <span>Новий пароль</span>
            <input
              type="password"
              autoComplete="new-password"
              className={field}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            {passwordTooShort ? (
              <span className="text-xs text-rose-300">
                Мінімум {MIN_PASSWORD_LENGTH} символів.
              </span>
            ) : null}
          </label>
          <label className="block space-y-1 text-sm">
            <span>Повторіть новий пароль</span>
            <input
              type="password"
              autoComplete="new-password"
              className={field}
              value={passwordRepeat}
              onChange={(event) => setPasswordRepeat(event.target.value)}
            />
            {passwordMismatch ? (
              <span className="text-xs text-rose-300">Паролі не співпадають.</span>
            ) : null}
          </label>
        </div>
        <p className="text-xs text-muted-foreground">
          Після зміни всі сеанси користувача буде завершено, він увійде з новим
          паролем.
        </p>
        <div className="flex justify-end">
          <Button type="button" disabled={pending || !passwordReady} onClick={savePassword}>
            Змінити пароль
          </Button>
        </div>
      </section>

      <section className="space-y-2 rounded-card border border-border bg-card p-4 text-sm">
        <h2 className="font-semibold">Стан облікового запису</h2>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-1 md:grid-cols-3">
          <dt className="text-muted-foreground">Підтвердження email</dt>
          <dd>{account.emailVerifiedLabel ?? "не підтверджено"}</dd>
          <dt className="text-muted-foreground">Невдалі входи</dt>
          <dd>{account.loginFailedAttempts}</dd>
          <dt className="text-muted-foreground">Вхід заблоковано до</dt>
          <dd>{account.loginLockedLabel ?? "—"}</dd>
          <dt className="text-muted-foreground">Деактивовано</dt>
          <dd>{account.deactivatedLabel ?? "—"}</dd>
          <dt className="text-muted-foreground">Двофакторна автентифікація</dt>
          <dd>{account.twoFactorEnabled ? "Увімкнено" : "Вимкнено"}</dd>
          <dt className="text-muted-foreground">Підписники / підписки</dt>
          <dd>
            {account.followerCount} / {account.followingCount}
          </dd>
          <dt className="text-muted-foreground">Версія авторизації</dt>
          <dd>{account.authVersion}</dd>
          <dt className="text-muted-foreground">Останнє оновлення профілю</dt>
          <dd>{account.updatedLabel}</dd>
        </dl>
      </section>

      <section className="space-y-2 rounded-card border border-border bg-card p-4 text-sm">
        <h2 className="font-semibold">Активні сеанси</h2>
        {account.sessions.length === 0 ? (
          <p className="text-muted-foreground">Активних сеансів немає.</p>
        ) : (
          <ul className="space-y-2">
            {account.sessions.map((session) => (
              <li key={session.id} className="rounded-md border border-border p-3">
                <div className="break-all">IP: {session.ipAddress ?? "—"}</div>
                <div className="break-all text-xs text-muted-foreground">
                  {session.userAgent ?? "—"}
                </div>
                <div className="text-xs text-muted-foreground">
                  Створено {session.createdLabel} · діє до {session.expiresLabel}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {error ? (
        <p role="alert" className="text-sm text-rose-300">
          {error}
        </p>
      ) : null}
      {saved ? (
        <p role="status" className="text-sm text-emerald-300">
          {saved}
        </p>
      ) : null}
    </div>
  );
}
