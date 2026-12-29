import { groq } from '@crumbleerp/clarity'
import { renderAsync } from '@resvg/resvg-js'
import {
    BorderStyle, CharacterSet, Document, ExternalHyperlink, HorizontalPositionRelativeFrom, ImageRun, Packer, Paragraph,
    LineRuleType, UnderlineType, ShadingType, Tab, TabStopType, TextRun, VerticalPositionRelativeFrom,
    type ParagraphChild, type TabStopDefinition
} from 'docx'
import MarkdownIt from 'markdown-it'
import type { H3Event } from 'h3'
import locales from '~~/i18n/locales'

interface CvData {
    summary: { title: string, description: string, content: string, image: string, status: string, location?: string, languages?: string }
    skills: { type: string, name: string, priority?: number }[]
    experience: {
        name: string, logo?: string, footer?: string
        positions: { name: string, description?: string, skills?: { name: string }[], duration: { from: string, to?: string } }[]
    }[]
    links: Record<string, { label: string, to: string } | null>
}

const ACCENT = useRuntimeConfig().public.theme.accent.replace('#', '').toUpperCase()

const color = {
    text: '000000', value: '383838', dimmed: '595959', comment: '767676', border: 'C2C2C2', bg: 'FFFFFF',
    primary: ACCENT, success: '00BC7D', warning: 'FF6900', error: 'FF2056', info: '00B8DB', purple: 'AD46FF',
    amber: 'FE9A00', indigo: '615FFF'
}
const FONT = 'Cascadia Code'

// A4, отступ 8 мм в твипах.
const PAGE = { width: 11906, height: 16838 }
const PADDING = 454
const SECTION_GAP = 130
const SIZE = { body: 20, heading: 27 } // полупункты
const LINE = 240 // межстрочный, 240 = одинарный

const md = new MarkdownIt()

const SETTINGS_XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
    + '<w:embedTrueTypeFonts/><w:displayBackgroundShape/><w:evenAndOddHeaders w:val="false"/>'
    + '<w:compat><w:compatSetting w:val="15" w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word"/></w:compat>'
    + '</w:settings>'

// --- примитивы ---

interface RunStyle { color?: string, bold?: boolean, italics?: boolean, size?: number, fill?: string }
const run = (text: string, style: RunStyle = {}) => new TextRun({ text, font: FONT, size: style.size ?? SIZE.body, color: style.color ?? color.value, bold: style.bold, italics: style.italics, shading: style.fill ? { type: ShadingType.CLEAR, color: 'auto', fill: style.fill } : undefined })
// ссылки — акцентным синим с подчёркиванием, как ссылки на сайте
const link = (text: string, href: string, style: RunStyle = {}) => new ExternalHyperlink({ link: href, children: [new TextRun({
    text, font: FONT, size: style.size ?? SIZE.body, color: style.color ?? color.primary, bold: style.bold,
    underline: { type: style.color === color.comment ? UnderlineType.NONE : UnderlineType.SINGLE, color: color.primary },
})] })
/** Pages добавляет отступ между абзацами, игнорируя spacing; строки внутри одного абзаца (через перенос) идут плотно */
// у переноса — размер абзаца: без него Pages считает высоту по шрифту по умолчанию, и первая строка отходит дальше остальных
const lines = (rows: ParagraphChild[][], size = SIZE.body) => rows.flatMap((row, index) =>
    index ? [new TextRun({ text: '', break: 1, size, font: FONT }), ...row] : row)
// межстрочный интервал точный (1.3 от кегля абзаца): «авто» Pages считает по метрикам Cascadia Code — выходит ~1.5
interface ParaOptions {
    after?: number, before?: number, indent?: { left?: number, right?: number, hanging?: number }
    pageBreakBefore?: boolean, keepNext?: boolean, size?: number, factor?: number, lineHeight?: number
    tabs?: TabStopDefinition[]
}
const para = (children: ParagraphChild[], options: ParaOptions = {}) => new Paragraph({
    children,
    indent: options.indent,
    keepLines: true,
    keepNext: options.keepNext,
    pageBreakBefore: options.pageBreakBefore,
    tabStops: options.tabs,
    spacing: {
        before: options.before ?? 0, after: options.after ?? 0,
        line: options.lineHeight ?? Math.round((options.size ?? SIZE.body) * 10 * (options.factor ?? 1.3)),
        lineRule: LineRuleType.EXACT,
    },
    // размер знака абзаца — иначе Pages считает высоту строки по шрифту по умолчанию
    run: { size: options.size ?? SIZE.body },
})

const experienceCommand = (uptime: string) => [
    run('~/experience', { bold: true, color: color.text, size: 22 }),
    run('  $', { color: color.primary }), run(' echo '),
    run('"($DURATION)"', { color: color.info }),
    run(' && ', { color: color.dimmed }), run('cat '),
    run('experience.conf', { color: color.success }),
    run(`  (${uptime})`, { color: color.comment }),
]

const tab = () => new TextRun({ children: [new Tab()], font: FONT, size: SIZE.body })
// Граница абзаца следует за отступами текста, поэтому у разделителя свой абзац без отступов.
const divider = (gap = SECTION_GAP, before = gap) => new Paragraph({
    keepNext: true,
    border: { top: { style: BorderStyle.SINGLE, size: 6, color: color.border, space: 0 } },
    spacing: { before, after: 0, line: gap, lineRule: LineRuleType.EXACT },
})

/**
 * Таблица шрифтов: Cascadia Code со встроенными начертаниями. Если встроенный шрифт не подхватился,
 * Word подбирает замену по altName/panose/family/pitch — указываем моноширинный Courier New
 */
const fontTableXml = (regularKey: string, boldKey: string) => '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<w:fonts xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
    + `<w:font w:name="${FONT}"><w:altName w:val="Courier New"/><w:panose1 w:val="020B0609020000020004"/><w:charset w:val="00"/><w:family w:val="modern"/><w:pitch w:val="fixed"/>`
    + `<w:embedRegular r:id="rId1" w:fontKey="{${regularKey}}"/><w:embedBold r:id="rId2" w:fontKey="{${boldKey}}"/></w:font>`
    + '<w:font w:name="Courier New"><w:panose1 w:val="02070309020205020404"/><w:charset w:val="00"/><w:family w:val="modern"/><w:pitch w:val="fixed"/></w:font>'
    + '</w:fonts>'

// --- markdown → runs/абзацы (жирный, курсив, ссылки, код) ---

const inlineRuns = (source: string, base: RunStyle = {}): ParagraphChild[] => {
    const tokens = md.parseInline(source, {})[0]?.children ?? []
    const out: ParagraphChild[] = []
    let bold = 0, italics = 0, href: string | undefined
    for (const token of tokens) {
        const style = { ...base, bold: base.bold === true || bold > 0 ? true : undefined, italics: italics > 0 || undefined, color: bold > 0 && !base.color ? color.text : base.color }
        if (token.type === 'strong_open') bold++
        else if (token.type === 'strong_close') bold--
        else if (token.type === 'em_open') italics++
        else if (token.type === 'em_close') italics--
        else if (token.type === 'link_open') href = token.attrGet('href') ?? undefined
        else if (token.type === 'link_close') href = undefined
        else if (token.type === 'softbreak' || token.type === 'hardbreak') out.push(run(' ', style))
        else if (token.type === 'text' || token.type === 'code_inline') {
            out.push(href ? link(token.content, href, { ...style, color: color.primary }) : run(token.content, style))
        }
    }
    return out
}

interface Block { kind: 'paragraph' | 'list' | 'quote' | 'heading', items: string[] }
/** Разбор markdown на блоки верхнего уровня: абзац, список (по пунктам), цитата, заголовок */
const blocks = (source: string): Block[] => {
    const result: Block[] = []
    const tokens = md.parse(source.replace(/^::.*$/gm, ''), {})
    let depth = 0
    let current: Block | undefined
    for (const token of tokens) {
        if (token.type === 'bullet_list_open' || token.type === 'ordered_list_open') { if (!depth) result.push(current = { kind: 'list', items: [] }); depth++ }
        else if (token.type === 'bullet_list_close' || token.type === 'ordered_list_close') { depth--; if (!depth) current = undefined }
        else if (token.type === 'blockquote_open') { if (!depth) result.push(current = { kind: 'quote', items: [] }); depth++ }
        else if (token.type === 'blockquote_close') { depth--; if (!depth) current = undefined }
        else if (token.type === 'heading_open' && !depth) result.push(current = { kind: 'heading', items: [] })
        else if (token.type === 'paragraph_open' && !depth) result.push(current = { kind: 'paragraph', items: [] })
        else if (token.type === 'inline' && current) current.items.push(token.content)
    }
    return result.filter(block => block.items.length)
}

// --- картинки ---

const toRaster = async (src: string, height: number) => {
    const response = await useNitroApp().localFetch(`/_ipx/h_${height}&f_png/${src}`)
    if (!response.ok || response.headers.get('content-type') !== 'image/png') return undefined
    const data = Buffer.from(await response.arrayBuffer())
    return { data, type: 'png' as const, width: data.readUInt32BE(16), height: data.readUInt32BE(20) }
}

const bareUrl = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')

// --- сборка ---

export const useCvDocx = (event: H3Event): { build: () => Promise<Buffer>, cached: () => Promise<Response> } => {
    const fonts = useFonts()

    async function build(): Promise<Buffer> {
        const locale = getRouterParam(event, 'locale') as keyof typeof locales
        if (!locale || !(locale in locales)) throw createError({ status: 400, message: 'Locale is undefined' })
        const t = locales[locale]
        const config = useRuntimeConfig().public

        const data = await useClarity().fetch<CvData>(groq`{
        "summary": *[_type == "summary"][0]{
            "title": title[$locale],
            "description": description[$locale],
            "content": content[$locale],
            "image": image.asset->url,
            "status": status[$locale],
            "languages": languages[$locale],
            "location": location[$locale],
        },
        "skills": *[_type == "skill"] | order(type asc, name asc) { type, name, priority },
        "experience": *[_type == "experience"]{
            "footer": footer[$locale],
            "name": name[$locale],
            "positions": positions[]{
                "name": name[$locale],
                "description": coalesce(description[$locale], descriptionShort[$locale]),
                "skills": skills[]->{ name, priority } | order(coalesce(priority, 0) desc, name asc),
                duration,
            } | order(duration.from desc),
            "logo": logo.light.asset->url,
        } | order(positions[0].duration.from desc),
        "links": {
            "email": *[_type == "link" && id == "email"][0] { "label": label[$locale], to },
            "phone": *[_type == "link" && id == "phone"][0] { "label": label[$locale], to },
            "telegram": *[_type == "link" && id == "telegram"][0] { "label": label[$locale], to },
            "hh": *[_type == "link" && id == "hh"][0] { "label": label[$locale], to },
            "github": *[_type == "link" && id == "github"][0] { "label": label[$locale], to },
            "linkedin": *[_type == "link" && id == "linkedin"][0] { "label": label[$locale], to },
        },
    }`, { locale })

        const summary = data.summary
        const experience = data.experience ?? []
        const total = (from?: string, to?: string) => from ? useExperience(event, from, to) : undefined
        const range = (from: string, to?: string) => useExperience(event, from, to).period().split(' / ')[0]!

        // шапка в docx тонкая: опыт важнее карточки кандидата
        const identity = cvIdentity(summary.title ?? '')
        const groups = Object.entries(Object.groupBy(data.skills ?? [], skill => skill.type))
            .map(([type, items]) => ({ type, items: [...items!].sort(byPriority) }))
            .filter(group => group.items.length)
            .sort((a, b) => b.items.length - a.items.length)
        const uptime = total(experience.at(-1)?.positions?.at(-1)?.duration?.from, experience.at(0)?.positions?.at(0)?.duration?.to)?.duration() ?? ''
        // картинки грузим параллельно: фото и логотипы
        const [photo, logos, [regular, bold]] = await Promise.all([
            summary.image ? toRaster(summary.image, 200).catch(() => undefined) : undefined,
            Promise.all(experience.map(company => company.logo ? toRaster(company.logo, 112).catch(() => undefined) : undefined)),
            Promise.all([fonts.load('Cascadia Code', 400), fonts.load('Cascadia Code', 700)]),
        ])

        const children: Paragraph[] = []
        const photoPx = 136
        const profileIndent = { left: PADDING + (photo ? photoPx * 15 + 255 : 0), right: PADDING }
        const { email, phone, telegram, github, linkedin, hh } = data.links ?? {}
        const contactLabel = (url: string) => {
            if (url.startsWith('mailto:')) return url.slice(7)
            if (url.startsWith('tel:')) return url.slice(4).replace(/^\+?7(\d{3})(\d{3})(\d{2})(\d{2})$/, '+7 $1 $2-$3-$4')
            if (url.startsWith('https://hh.ru/')) return 'hh.ru'
            return bareUrl(url)
        }
        const gap = () => run('  ')
        const portrait = photo ? [new ImageRun({
            type: photo.type, data: photo.data, transformation: { width: photoPx, height: photoPx },
            floating: {
                horizontalPosition: { relative: HorizontalPositionRelativeFrom.PAGE, offset: PADDING * 635 },
                verticalPosition: { relative: VerticalPositionRelativeFrom.PARAGRAPH, offset: 0 },
            },
        })] : []
        const profile = [
            ...(uptime ? [[run(`# ${t.sections.experience.toLowerCase()}: ${uptime}`, { color: color.primary })]] : []),
            ...(summary.status ? [[run(`# ${summary.status}`, { color: color.dimmed })]] : []),
            ...([summary.location, summary.languages].some(Boolean)
                ? [[run([summary.location, summary.languages].filter(Boolean).join('  /  '))]] : []),
        ]
        const contacts = [
            [email?.to, phone?.to, telegram?.to],
            [config.site.url, hh?.to, github?.to, linkedin?.to],
        ].map(row => row.filter((url): url is string => !!url).flatMap((url, index) => [
            ...(index ? [gap()] : []), link(contactLabel(url), url.replace(/^tel:7(?=\d{10}$)/, 'tel:+7')),
        ])).filter(row => row.length)

        children.push(para([
            ...portrait, run(identity.user ?? identity.role, { color: color.text, bold: true, size: SIZE.heading }),
        ], { size: SIZE.heading, indent: profileIndent }))
        if (identity.user) children.push(para([run(identity.role, { color: color.text })], { indent: profileIndent }))
        if (profile.length) children.push(para(lines(profile), { before: 110, indent: profileIndent }))
        if (contacts.length) children.push(para(lines(contacts), { before: 110, indent: profileIndent }))
        if (summary.description) children.push(para(inlineRuns(summary.description), {
            before: 175, indent: { left: PADDING, right: PADDING },
        }))

        if (groups.length) children.push(divider())
        for (const group of groups) {
            const left = PADDING + 1120
            children.push(para([
                run(group.type, { color: color.warning }), tab(),
                ...group.items.flatMap((skill, index) => [
                    ...(index ? [gap()] : []), run(skill.name.replaceAll(' ', '\u00a0')),
                ]),
            ], {
                factor: 1.27, before: 25,
                indent: { left, hanging: left - PADDING, right: PADDING },
                tabs: [{ type: TabStopType.LEFT, position: left }],
            }))
        }

        const experienceIndent = { left: PADDING, right: PADDING }
        if (experience.length) {
            children.push(divider(), para(experienceCommand(uptime), { keepNext: true, lineHeight: 305, indent: experienceIndent }))
        }

        // ExperienceItem: h-7 при базовом text-terminal 15 px.
        const scale = SIZE.body * 2 / 3 / 15
        const logoPx = Math.round(28 * scale)
        const logoLeft = experienceIndent.left

        // Табуляция и выступ первой строки оставляют поля и значения в одном текстовом потоке.
        const key = logoLeft, equals = key + 1050, value = equals + 226
        const leftTab = (position: number): TabStopDefinition => ({ type: TabStopType.LEFT, position })
        const fieldPrefix = (label: string) => label ? [run(label, { color: color.dimmed }), tab(), run('=', { color: color.border }), tab()] : []
        const field = (label: string, runs: ParagraphChild[], options: ParaOptions = {}) => {
            children.push(para([
                ...fieldPrefix(label),
                ...runs,
            ], {
                indent: { left: value, hanging: label ? value - key : 0, right: experienceIndent.right },
                tabs: [leftTab(equals), leftTab(value)],
                before: 54, factor: 1.27,
                ...options,
            }))
        }

        const initialMark = async (name: string) => {
            const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48">
                <rect width="48" height="48" fill="#${color.primary}" fill-opacity=".1"/>
                <text x="24" y="31" text-anchor="middle" font-family="${FONT}" font-size="20" font-weight="700" fill="#${color.primary}">&#${name.codePointAt(0)};</text></svg>`
            const image = await renderAsync(svg, {
                font: { fontFiles: [regular.file, bold.file], loadSystemFonts: false },
                fitTo: { mode: 'zoom', value: 4 },
            })
            return mark(image.asPng(), logoPx)
        }
        const mark = (data: Buffer, width: number) => new ImageRun({
            type: 'png', data,
            transformation: { height: logoPx, width },
            floating: {
                horizontalPosition: { relative: HorizontalPositionRelativeFrom.PAGE, offset: logoLeft * 635 },
                verticalPosition: { relative: VerticalPositionRelativeFrom.PARAGRAPH, offset: 0 },
            },
        })

        for (const [companyIndex, company] of experience.entries()) {
            const period = total(company.positions.at(-1)?.duration.from, company.positions.at(0)?.duration.to)
            const count = company.positions.length
            const companyTotal = period?.duration() ?? ''
            const logo = logos[companyIndex]

            const newPage = companyIndex === 2
            const periodText = period ? range(company.positions.at(-1)!.duration.from, company.positions.at(0)!.duration.to) : ''
            const logoMark = logo
                ? mark(logo.data, Math.round(logoPx * logo.width / logo.height))
                : await initialMark(company.name)
            const headerLine = Math.round((logoPx * 15 + SIZE.body * 13) / 2)
            if (!newPage) children.push(divider(240, companyIndex === 0 ? SECTION_GAP : 240))
            children.push(para([
                logoMark,
                // Текстовый эквивалент логотипа для извлечения из DOCX и PDF.
                run(company.name, logo ? { color: color.bg } : { size: Math.round(16 * scale * 1.5), bold: true, color: color.text }),
                tab(), run(periodText, { color: color.text }), run(`  # ${companyTotal}`, { color: color.comment }),
            ], {
                pageBreakBefore: newPage, keepNext: true, lineHeight: headerLine,
                after: logoPx * 15 - headerLine + Math.round(10 * scale * 15),
                indent: { left: logoLeft + (logo ? 0 : logoPx * 15 + Math.round(12 * scale * 15)), right: experienceIndent.right },
                tabs: [{ type: TabStopType.RIGHT, position: PAGE.width - experienceIndent.right }],
            }))

            const stack = new Set(company.positions.flatMap(position =>
                position.skills?.map(skill => skill.name.replaceAll(' ', '\u00a0')) ?? []))
            for (const [index, position] of company.positions.entries()) {
                const { from, to } = position.duration
                const role: ParagraphChild[] = [run(position.name, { color: color.text, bold: true })]
                if (count > 1) {
                    role.push(tab(), run(range(from, to), { color: color.comment }))
                }
                field('role', role, {
                    keepNext: true, before: index ? 300 : 54,
                    tabs: [leftTab(equals), leftTab(value), { type: TabStopType.RIGHT, position: PAGE.width - experienceIndent.right }],
                })

                const description = blocks(position.description ?? '').flatMap(block => block.items.map(item => [
                    ...(block.kind === 'list' ? [run('• ')] : []),
                    ...inlineRuns(item, block.kind === 'heading' || block.kind === 'quote' ? { bold: true } : {}),
                ]))
                description.forEach((runs, line) => field(line ? '' : 'summary', runs, {
                    before: count > 1 ? 100 : 54,
                    keepNext: line === description.length - 1 && index === count - 1 && stack.size > 0,
                }))
            }
            if (stack.size) field('stack', [run(`[${[...stack].join(', ')}]`)], { before: count > 1 ? 200 : 54 })
            if (company.footer) field('extra', inlineRuns(company.footer))
        }

        const document = new Document({
            creator: config.site.author,
            title: summary.title,
            description: summary.description,
            // имена без пробелов — это имена файлов в word/fonts; в документ оба начертания подключаются одним семейством в fontTable ниже
            fonts: [
                { name: 'CascadiaCode-Regular', data: Buffer.from(regular.data as ArrayBuffer), characterSet: CharacterSet.ANSI },
                { name: 'CascadiaCode-Bold', data: Buffer.from(bold.data as ArrayBuffer), characterSet: CharacterSet.ANSI },
            ],
            styles: {
                default: { document: { run: { font: FONT, size: SIZE.body, color: color.value }, paragraph: { spacing: { before: 0, after: 0, line: LINE } } } },
                paragraphStyles: [{ id: 'Normal', name: 'Normal', run: { font: FONT, size: SIZE.body, color: color.value }, paragraph: { spacing: { before: 0, after: 0, line: LINE } } }],
            },
            sections: [{
                properties: { page: { size: PAGE, margin: { top: PADDING, bottom: PADDING, left: 0, right: 0, header: 0, footer: 0, gutter: 0 } } },
                children,
            }],
        })

        setHeader(event, 'Content-Disposition', cvDisposition(cvFileStem(summary.title ?? ''), 'docx'))
        setHeader(event, 'Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
        // docx кладёт шрифт в word/fonts, но не включает embedTrueTypeFonts — без флага Word и LibreOffice его игнорируют.
        // fontTable переписываем: одно семейство с обычным и жирным начертанием и моноширинная замена,
        // если программа встроенные шрифты не читает (Pages, Google Docs)
        // LibreOffice распознаёт встроенные шрифты только с GUID в верхнем регистре.
        const [regularKey, boldKey] = document.FontTable.fontOptionsWithKey.map(font => font.fontKey.toUpperCase())
        if (!regularKey || !boldKey) throw new Error('Missing embedded CV fonts')
        return Packer.toBuffer(document, false, [
            { path: 'word/settings.xml', data: SETTINGS_XML },
            { path: 'word/fontTable.xml', data: fontTableXml(regularKey, boldKey) },
        ])
    }

    async function cached(): Promise<Response> {
        const locale = getRouterParam(event, 'locale')
        if (!useRuntimeConfig().public.locales.includes(locale ?? '')) throw createError({ status: 400, message: 'Invalid locale' })
        const response = await useNitroApp().localFetch(`/api/public/${locale}/cv.docx`)
        if (!response.ok) throw createError({ status: response.status, message: 'DOCX generation failed' })
        return response
    }

    return { build, cached }
}
