<script setup lang="ts">
    import type { Highlighter } from '@nuxtjs/mdc'
    import { highlight as highlightOptions, rehypePlugins } from '#mdc-imports'
    import { documentCommand } from '~/lib/document'
    import { useCmsStore } from '~/stores/cms'

    const props = defineProps<{
        id: string
    }>()
    const { t } = useI18n()
    const cmsStore = useCmsStore()

    const { data } = await cmsStore.about(() => props.id)

    const highlighter: Highlighter = async (...args) => {
        const { default: highlight } = await import('#mdc-highlighter')
        return highlight(...args)
    }

    const parserOptions = {
        rehype: { plugins: rehypePlugins },
        highlight: { ...highlightOptions, highlighter },
    }

    const groups = computed<{ type: string, items: Pick<Skill, 'name' | 'type'>[] }[]>(() => cmsStore.group(data.value?.stack?.map((item) => ({ ...item, type: item.type || 'other' }))))
</script>

<template>
    <MDC v-if="data?.about || groups.length" v-slot="{ body, data: metadata, toc }" :value="data?.about ?? ''" :parser-options="parserOptions" :partial="false">
        <LayoutSection
            name="about"
            class="scroll-mt-header"
            :title="documentCommand(`projects/${props.id}`, { file: data?.about ? 'about.md' : undefined, stack: !!groups.length, contents: !!toc?.links.length })"
            :contact="false"
        >
            <div class="flex flex-col md:flex-row">
                <CommonContents :links="toc?.links">
                    <template v-if="groups.length" #before>
                        <CommonTSV id="stack" class="scroll-mt-24" :label="t('labels.stack')" :rows="groups.map((group) => ({ type: group.type, items: group.items.map((item) => item.name) }))"/>
                    </template>
                </CommonContents>
                <article v-if="data?.about && body" class="flex min-w-0 flex-1 flex-col gap-4 p-8 max-sm:p-4">
                    <MDCRenderer :body :data="metadata" class="md md-project overflow-x-auto text-sm/5.5"/>
                    <p v-if="data.copyright" class="text-sm text-comment"># {{ data.copyright }}</p>
                </article>
            </div>
        </LayoutSection>
    </MDC>
</template>
