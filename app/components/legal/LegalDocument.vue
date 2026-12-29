<script setup lang="ts">
    import { documentCommand } from '~/lib/document'

    const props = defineProps<{
        id: string
        title: string
        description?: string
        content?: string
    }>()
</script>

<template>
    <MDC v-slot="{ body, toc }" :value="props.content ?? ''" :partial="false">
        <LayoutSection name="legal" aria-labelledby="legal-title" :title="documentCommand('legal/', { file: `${props.id}.md`, contents: !!toc?.links.length })" :contact="false">
            <article class="wrap-anywhere">
                <header class="flex flex-col gap-3 p-8 max-sm:p-4">
                    <h1 id="legal-title" class="text-4xl! leading-tight max-sm:text-2xl!"><span aria-hidden="true" class="text-comment"># </span>{{ props.title }}</h1>
                    <MDC v-if="props.description" v-slot="{ body: description }" :value="props.description">
                        <MDCRenderer v-if="description" :body="description" :prose="false" class="md-legal max-w-3xl text-sm/5.5 text-dimmed"/>
                    </MDC>
                </header>

                <div v-if="props.content && body" class="flex flex-col border-t max-lg:border-b md:flex-row">
                    <CommonContents :links="toc?.links"/>
                    <MDCRenderer :body="body" :prose="false" class="md-legal min-w-0 flex-1 p-8 text-terminal/6.5 text-default/78 max-sm:p-4 max-sm:text-sm/6"/>
                </div>
            </article>
        </LayoutSection>
    </MDC>
</template>
