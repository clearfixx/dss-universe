# DSS Design System

Internal, framework-independent semantic contracts and future component recipes. CSS runtime values remain in `apps/web/src/app/globals.css`. Build with `pnpm --filter @dss/design-system build`; consumers use the public package export. The web contract tests verify the actual stylesheet. No theme activation or React provider is introduced. Tailwind source discovery will be verified when static recipe classes are introduced in DS-03.
