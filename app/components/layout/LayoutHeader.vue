<script setup lang="ts">
    import { en, ru } from '@nuxt/ui/locale'
    import { useScroll } from '@vueuse/core'
    import Logo from '~/assets/svg/logo.svg?raw'
    import { useAssistantStore } from '~/stores/assistant'

    const { locale, setLocale, t } = useI18n()
    const assistantStore = useAssistantStore()
    const language = computed<'ru' | 'en'>({
        get: () => locale.value,
        set: value => { void setLocale(value) },
    })
    const scroll = useScroll(document)
    const header = computed<number>(() => window ? parseFloat(window.getComputedStyle(document.documentElement).getPropertyValue('--ui-header-height')) : 0)
</script>

<template>
    <header class="sticky top-0 z-50 h-header border-b border-default bg-default/75 backdrop-blur transition-colors duration-500" :class="header >= scroll.y.value && 'lg:border-bg!'">
        <NuxtContainer class="flex items-center gap-1.5 h-full max-w-dvw">
            <NuxtLink class="me-auto" :to="`/${locale}`" v-html="Logo" aria-label="xlsft" :prefetch="false"/>
            <NuxtButton variant="outline" color="neutral" icon="mingcute:download-2-line" class="max-w-8 justify-center" :aria-label="t('labels.download_cv')" :ui="{ leadingIcon: 'text-default!' }" @click="assistantStore.ask('show_downloads')"></NuxtButton>
            <NuxtColorModeButton variant="subtle" :ui="{ base: '*:cursor-nw-resize! cursor-nw-resize! hover:opacity-75! transition-opacity' }"/>
            <label class="relative inline-flex items-center gap-2 rounded-md bg-default px-2.5 py-1.5 text-sm text-highlighted ring ring-inset ring-accented hover:bg-elevated focus-within:ring-2 focus-within:ring-primary max-md:hidden">
                <span aria-hidden="true">{{ locale === 'ru' ? '🇷🇺' : '🇺🇸' }}</span>
                <span>{{ locale === 'ru' ? ru.name : en.name }}</span>
                <NuxtIcon name="mingcute:down-line" class="size-5 text-dimmed"/>
                <select v-model="language" class="absolute inset-0 size-full cursor-nw-resize! opacity-0">
                    <option v-for="item in [en, ru]" :key="item.code" :value="item.code">{{ item.name }}</option>
                </select>
            </label>
            <NuxtButton variant="outline" color="neutral" class="max-w-8 justify-center min-md:hidden" @click="setLocale(locale === 'en' ? 'ru' : 'en')">{{ locale === 'en' ? '🇷🇺' : '🇺🇸' }}</NuxtButton>
        </NuxtContainer>
    </header>
</template>
