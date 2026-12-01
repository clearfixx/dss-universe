# DSS Design System

Internal, framework-independent semantic contracts and component recipes. CSS runtime values remain in `apps/web/src/app/globals.css`. Build with `pnpm --filter @dss/design-system build`; consumers use the public package export. The web contract tests verify the actual stylesheet. No theme activation or React provider is introduced. Static recipe classes are registered through the explicit Tailwind @source in the web stylesheet. Button and icon sizes share the same recipe; React rendering and class merging remain in the web component.
