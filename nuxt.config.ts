import { createRequire } from 'node:module'
import { DefaultHighlightLangs } from '@nuxtjs/mdc'
import tailwindcss from '@tailwindcss/vite'
const satoriRequire = createRequire(createRequire(import.meta.url).resolve('satori'))

const imageDomains = ['plebekellogufcor.begetcdn.cloud', 's3.ru1.storage.beget.cloud']

const site = {
    url: 'https://cv.xlsft.com',
    author: 'xlsft',
    address: {
        locality: 'Санкт-Петербург',
        region: 'Ленинградская область',
        postal: '195112',
        country: 'Россия',
    },
}

const metrics = {
    yandex: 103237740,
    gtag: 'GTM-TFT8VB5P',
}

export default defineNuxtConfig({
    compatibilityDate: '2025-05-15',
    devtools: { enabled: true },
    icon: {
        clientBundle: { icons: ['mingcute:user-3-line', 'mingcute:lock-line', 'mingcute:enter-door-line', 'mingcute:folder-open-line', 'mingcute:mail-line', 'mingcute:exit-line', 'mingcute:refresh-2-line'] },
    },
    css: ['~/assets/css/main.css'],
    vite: { plugins: [tailwindcss() as any] },
    site: { url: site.url },
    robots: { disallow: ['/admin', '/content', '/api'] },
    nitro: {
        preset: 'node-cluster',
        compressPublicAssets: true,
        storage: {
            'chat:requests': { driver: 'fs', base: './.data/chat-requests' },
            'cache:binary:ipx': { driver: 'fs', base: './.data/ipx-variants' },
            'ipx': { driver: 'fs', base: './.data/ipx' },
        },
        externals: {
            traceInclude: [satoriRequire.resolve('harfbuzzjs/hb.wasm')]
        }
    },
    routeRules: {
        '/admin/**': { ssr: false, headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } },
        '/api/admin/**': { headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } },
        // Page middleware caches the complete HTML so hydration does not depend on _payload.json.
        '/**': {
            headers: {
                'x-content-type-options': 'nosniff',
                'cross-origin-opener-policy': 'same-origin',
                'x-frame-options': 'SAMEORIGIN',
                'referrer-policy': 'strict-origin-when-cross-origin',
                'permissions-policy': 'camera=(), microphone=(), geolocation=()',
                'content-security-policy': 'default-src \'self\'; script-src \'self\' \'unsafe-inline\' \'unsafe-eval\' https:; style-src \'self\' \'unsafe-inline\' https:; img-src \'self\' data: blob: https:; media-src \'self\' https://plebekellogufcor.begetcdn.cloud; font-src \'self\' data:; connect-src \'self\' https: wss:; frame-src \'self\' https:; worker-src \'self\' blob:; frame-ancestors \'self\'; base-uri \'self\'; form-action \'self\''
            }
        },
        '/api/**': { cache: false },
        '/vendor/**': { cache: false },
        '/_ipx/**': { cache: false },
        '/_fonts/**': { headers: { 'cache-control': 'public, max-age=31536000, immutable' } },
        '/api/sitemap': { cache: { maxAge: 3600, swr: true, staleMaxAge: 86400 } },
    },
    app: {
        head: {
            charset: 'utf-8',
            viewport: 'width=device-width, initial-scale=1',
            meta: [
                { property: 'business:contact_data:locality', content: site.address.locality },
                { property: 'business:contact_data:region', content: site.address.region },
                { property: 'business:contact_data:postal_code', content: site.address.postal },
                { property: 'business:contact_data:country_name', content: site.address.country },
                { name: 'author', content: site.author },
                { name: 'copyright', content: `${site.author} @ ${new Date().getFullYear()}` },
                { name: 'robots', content: 'index, follow' }
            ],
            link: [
                { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
                { rel: 'icon', type: 'image/png', href: '/favicon.png' },
            ]
        },
    },
    fonts: {
        families: [
            { name: 'Cascadia Code Variable', provider: 'none' },
            {
                name: 'Cascadia Mono',
                weights: [200, 300, 400, 500, 600, 700, 800, 900],
                global: true,
                preload: true,
                provider: 'google'
            },
        ],
    },
    hooks: {
        'build:manifest'(manifest) {
            // The assistant only opens on request. Keep its SDK off the initial page.
            for (const [id, chunk] of Object.entries(manifest)) {
                if (id.endsWith('assistant/Assistant.vue')) chunk.prefetch = false
                // SSR includes icon CSS. Only fetch Iconify when a new icon is mounted.
                if (chunk.dynamicImports) {
                    chunk.dynamicImports = chunk.dynamicImports.filter(dep => !dep.includes('@nuxt/icon/dist/runtime/components/'))
                }
            }
        },
        ready(nuxt) {
            // Nuxt supplies the Volar plugin through its own vue-router dependency.
            const plugin = 'vue-router/volar/sfc-route-blocks'
            const nuxtRequire = createRequire(createRequire(import.meta.url).resolve('nuxt/package.json'))
            nuxt.hook('prepare:types', ({ tsConfig }) => {
                const plugins = tsConfig.vueCompilerOptions?.plugins
                if (!plugins) return
                const index = plugins.indexOf(plugin)
                if (index >= 0) plugins[index] = nuxtRequire.resolve(plugin)
            })
        },
        'imports:extend'(imports) {
            for (let i = imports.length - 1; i >= 0; i -= 1) {
                const item = imports[i]
                if (item?.name === 'options' && item.from.includes('@nuxt/ui/dist/runtime/composables/useResizable')) {
                    imports.splice(i, 1)
                }
            }
        }
    },
    modules: [
        '@nuxtjs/i18n',
        '@pinia/nuxt',
        '@nuxt/ui',
        '@crumbleerp/clarity',
        '@nuxt/fonts',
        '@nuxtjs/seo',
        '@nuxt/image',
        '@nuxtjs/mdc',
        'nuxt-og-image',
        'nuxt-gtag',
    ],
    i18n: {
        strategy: 'prefix',
        compilation: {
            strictMessage: false,
        },
        defaultLocale: 'ru',
        locales: [
            { code: 'en', language: 'en-US', file: 'en.ts' },
            { code: 'ru', language: 'ru-RU', file: 'ru.ts' }
        ],
        bundle: {
            optimizeTranslationDirective: false
        }
    },
    ui: {
        prefix: 'Nuxt',
        experimental: { componentDetection: ['ChatMessage', 'Textarea', 'Avatar', 'Toast', 'Toaster'] },
    },
    serverHandlers: [{ route: '/_ipx/**', handler: '~~/server/handlers/ipx.ts' }],
    image: {
        domains: imageDomains,
    },
    mdc: {
        highlight: { langs: [...DefaultHighlightLangs, 'graphql'] },
        headings: {
            anchorLinks: false
        }
    },
    colorMode: {
        preference: 'dark',
        fallback: 'dark',
    },
    runtimeConfig: {
        databaseUrl: '',
        flow: { endpoint: '', session: '' },
        adminCmsUrl: 'http://clarity:3000/content',
        github: { token: '' },
        requests: { email: { host: '', port: 465, user: '', password: '', from: '', to: [] as string[] } },
        hcaptcha: { secret: '' },
        deepseek: { token: '', url: 'https://api.deepseek.com', models: '' },
        ai: {
            providers: ['deepseek', 'opencode'],
            recheck: 10,
            secret: '',
            mcp: '',
            debug: false,
            opencode: { bin: 'opencode', home: '' },
        },
        searxng: { url: '' },
        libreoffice: { bin: 'soffice' },
        redis: { url: '' },
        ipx: {
            domains: imageDomains,
            cdn: `https://${imageDomains[0]}/assets/`,
            origin: `https://${imageDomains[1]}/3f3deb6e7eb1-cv-xlsft-ru/assets/`,
        },
        cache: { pages: 120, stale: 600, cv: 259200, ipx: 2592000, warmupOnly: false },
        public: {
            site,
            metrics,
            locales: ['ru', 'en'],
            themes: ['dark', 'light'],
            theme: {
                background: { dark: '#000000', light: '#FFFFFF' },
                font: { dark: '#FFFFFF', light: '#000000' },
                border: { dark: '#404040', light: '#c2c2c2' },
                accent: '#2b7fff',
            },
            schema: {
                person: {
                    fullname: 'Илья Торшин',
                    firstname: 'Илья',
                    lastname: 'Торшин',
                    initials: 'Илья Т.',
                    position: 'Senior Frontend Engineer',
                },
                organization: {
                    name: 'xlsft',
                    legalName: 'ИП Торшин Илья Евгеньевич',
                    legalAddress: '398005, Липецкая область, Г.Липецк, Ул.Суворова, д.3, кв.19',
                    inn: '482308004814',
                    ogrn: '323480000011992',
                    url: 'https://xlsft.com',
                    email: 'job@xlsft.com',
                    logo: 'https://cdn.sanity.io/images/d5cxszmz/production/dd1cb4829f950c4e116d511ccf77af3b5c2ed26a-480x100.svg',
                    phone: '+7 (999) 750-66-23',
                },
            },
        },
    },
    $development: {
        runtimeConfig: {
            adminCmsUrl: '',
            ai: { secret: 'dev-mcp-secret' },
            searxng: { url: 'http://127.0.0.1:8890' },
        },
    },
    gtag: {
        initMode: 'manual',
        id: metrics.gtag,
        url: '/vendor/gtag/js'
    },
    schemaOrg: { enabled: false },
    sitemap: {
        exclude: ['/admin', '/admin/**', '/content/**'],
        sources: [
            '/api/sitemap',
        ]
    },
    experimental: {
        typescriptPlugin: true,
        payloadExtraction: false,
    },
    typescript: {
        tsConfig: { include: ['../test/**/*', '../vitest.config.ts', '../drizzle.config.ts'] },
    },
    ogImage: {
        componentDirs: ['og'],
    }
})
