<script setup lang="ts">
    import { useEventListener } from '@vueuse/core'
    import type { TocLink } from '@nuxtjs/mdc'
    import { contentsItems, type ContentsItem } from '~/lib/document'

    const props = defineProps<{
        links?: TocLink[]
    }>()
    const { t } = useI18n()
    const id = useId()

    const state = ref<{ open?: boolean, active?: string }>({})

    function track(): void {
        const end = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1
        const current = end ? items.value.at(-1) : items.value.findLast(({ id }) => {
            const heading = document.getElementById(id)
            return heading && heading.getBoundingClientRect().top <= 120
        })
        state.value.active = current?.id ?? items.value[0]?.id
    }

    const title = computed<string>(() => `\0p[toc] \0c# ${t('labels.contents')}`)
    const items = computed<ContentsItem[]>(() => contentsItems(props.links))

    onMounted(track)
    watch(items, track, { flush: 'post' })
    useEventListener('scroll', track, { passive: true })
    useEventListener('resize', track)
</script>

<template>
    <aside v-if="items.length || $slots.before" class="min-w-0 border-b only:w-full only:border-0 md:order-last md:w-72 md:shrink-0 md:border-b-0 md:border-l lg:w-85" :class="!$slots.before && 'print:hidden'">
        <div class="md:sticky md:top-header md:max-h-viewport md:overflow-y-auto">
            <slot name="before"/>
            <nav v-if="items.length" :aria-label="t('labels.contents')" class="text-sm/5.5 wrap-anywhere not-first:border-t md:py-8 print:hidden">
                <button type="button" class="flex w-full items-center justify-between p-4 sm:px-8 md:hidden" :aria-label="t('labels.contents')" :aria-expanded="!!state.open" :aria-controls="id" @click="state.open = state.open ? undefined : true">
                    <CommonHighlight :text="title"/>
                    <span aria-hidden="true" class="text-dimmed">{{ state.open ? '[−]' : '[+]' }}</span>
                </button>
                <CommonHighlight aria-hidden="true" class="hidden px-6 md:block" :text="title"/>
                <ol :id class="max-md:pb-3 md:mt-3 md:text-compact" :class="!state.open && 'max-md:hidden'">
                    <li v-for="item in items" :key="item.id">
                        <a
                            :href="`#${item.id}`"
                            :aria-current="state.active === item.id ? 'location' : undefined"
                            class="terminal-link contents-link flex items-baseline gap-ch-2 px-4 py-2 text-wrap! sm:px-8 md:px-6 md:py-1"
                            @click="state.open = undefined"
                        >
                            <span class="w-ch-2 shrink-0 text-right tabular-nums text-comment">{{ item.number }}</span>
                            <span>{{ item.text }}</span>
                        </a>
                    </li>
                </ol>
            </nav>
        </div>
    </aside>
</template>
