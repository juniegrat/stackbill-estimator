import { createRootRoute, HeadContent, Scripts } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { LocaleProvider } from '#/i18n/LocaleProvider'
import appCss from '../styles.css?url'

const themeInit = `(function(){try{var t=localStorage.getItem('stackbill-theme');if(t==='dark'||(!t&&window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.classList.add('dark')}}catch(e){}})()`

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'Stackbill — Cloud & SaaS Cost Estimator' },
      { name: 'theme-color', content: '#4f46e5' },
      { name: 'color-scheme', content: 'light dark' },
      {
        name: 'description',
        content:
          'Model the monthly cost of your cloud and SaaS stack — hosting, databases, storage, payments, compliance, and AI — with a curated, verified vendor price catalog.',
      },
      { property: 'og:title', content: 'Stackbill — Cloud & SaaS Cost Estimator' },
      {
        property: 'og:description',
        content:
          'Decision-grade monthly TCO, pass-through pricing, scenario comparison, and legacy-migration costing — in one shareable model.',
      },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary' },
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
    ],
  }),
  notFoundComponent: NotFound,
  shellComponent: RootDocument,
})

function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[1720px] items-center justify-center px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <section className="w-full max-w-md rounded-xl border border-border bg-card p-5 text-card-foreground shadow-sm">
        <p className="font-semibold text-sm">Page not found</p>
        <p className="mt-1 text-muted-foreground text-xs">The requested page does not exist.</p>
        <a
          href="/"
          className="mt-4 inline-flex rounded-lg border border-border px-3 py-2 text-muted-foreground text-xs transition-colors hover:bg-muted hover:text-foreground"
        >
          Return home
        </a>
      </section>
    </main>
  )
}

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
        {/* Apply saved theme before paint to avoid a flash. */}
        {/** biome-ignore lint/security/noDangerouslySetInnerHtml: tiny first-paint theme bootstrap, static string */}
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
      </head>
      <body suppressHydrationWarning className="bg-background text-foreground antialiased">
        <LocaleProvider>{children}</LocaleProvider>
        <Scripts />
      </body>
    </html>
  )
}
