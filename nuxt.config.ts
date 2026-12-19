import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'

// Only changed images receive a new URL on the next build.
const heroDir = new URL('./public/madrid-hero/', import.meta.url)
const heroVersions = Object.fromEntries(
  readdirSync(heroDir).filter(file => file.endsWith('.webp')).map(file => [
    file,
    createHash('sha256').update(readFileSync(new URL(file, heroDir))).digest('hex').slice(0, 12),
  ]),
)

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },

  vite: {
    define: { __HERO_VERSIONS__: JSON.stringify(heroVersions) },
  },

  routeRules: {
    '/madrid-hero/**': {
      headers: { 'cache-control': 'public, max-age=2592000' },
    },
  },

  modules: [
    '@nuxtjs/tailwindcss',
    '@nuxtjs/i18n',
    'nuxt-auth-utils',
  ],

  features: { inlineStyles: true },

  tailwindcss: {
    cssPath: '~/assets/css/main.css',
    configPath: 'tailwind.config.ts',
  },

  app: {
    head: {
      title: 'Hello Group',
      htmlAttrs: { lang: 'es' },
      link: [
        { rel: 'icon', type: 'image/png', href: '/brand/logo.png' },
      ],
      meta: [
        { name: 'description', content: 'Hello Group — alojamientos urbanos en Madrid y Hotel en Asturias' },
        { name: 'theme-color', content: '#008BFC' },
      ],
    },
  },

  i18n: {
    locales: [
      { code: 'es', language: 'es-ES', name: 'Español', file: 'es.json' },
      { code: 'en', language: 'en-GB', name: 'English', file: 'en.json' },
    ],
    defaultLocale: 'es',
    lazy: true,
    langDir: 'locales',
    strategy: 'prefix_except_default',
    detectBrowserLanguage: {
      cookieKey: 'ha_locale',
      redirectOn: 'root',
    },
  },

  runtimeConfig: {
    resendApiKey: process.env.RESEND_API_KEY || '',
    adminNotifyEmail: process.env.ADMIN_NOTIFY_EMAIL || '',
    insforgeApiKey: process.env.INSFORGE_API_KEY || '',
    databaseUrl: process.env.DATABASE_URL || '',
    awsAccessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
    awsSecretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
    awsEndpointUrlS3: process.env.AWS_ENDPOINT_URL_S3 || '',
    awsRegion: process.env.AWS_REGION || 'us-east-2',
    neonPhotoBucket: process.env.NEON_PHOTO_BUCKET || 'house-photos',
    public: {
      siteName: 'Hello Group',
      insforgeUrl: process.env.NUXT_PUBLIC_INSFORGE_URL || '',
      insforgeAnonKey: process.env.NUXT_PUBLIC_INSFORGE_ANON_KEY || '',
      googleMapsApiKey: process.env.NUXT_PUBLIC_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '',
      // Server enables Neon catalog when DATABASE_URL is set; these flags only force on/off.
      useNeonData: process.env.NUXT_PUBLIC_USE_NEON_DATA || '',
      useNeonAdmin: process.env.NUXT_PUBLIC_USE_NEON_ADMIN || 'false',
    },
  },

  nitro: {
    preset: 'vercel',
    prerender: {
      crawlLinks: false,
    },
  },
})
