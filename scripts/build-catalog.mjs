// Valida catalog/*.yaml ed emette dist/plugins.json nel formato dell'indice del Market.
// Il formato è quello che catalog-data.ts dell'app già legge per i plugin:
// { name, tier, identifier, description, overview, category, capabilities, commands,
//   platforms, maintainer, repo, docsUrl, version, addedAt, updatedAt }
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = new URL('..', import.meta.url).pathname
const CATALOG = join(ROOT, 'catalog')
const ORG = process.env.CATALOG_ORG ?? 'CesaTor'
const REPO = process.env.CATALOG_REPO ?? 'requrv-skills'
const SITE = process.env.CATALOG_SITE ?? `https://${ORG.toLowerCase()}.github.io/${REPO}`
const TIERS = new Set(['official', 'community'])
const SECRETS = [
  /requrv_sk_[A-Za-z0-9]{8,}/,
  /sk-[A-Za-z0-9]{20,}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /(?:api[_-]?key|token|password)\s*[:=]\s*['"]?[A-Za-z0-9_\-]{16,}/i
]

/** Il sottoinsieme di YAML che serve: scalari, liste inline, block scalars `>-`. */
function parseYaml(text) {
  const out = {}
  const lines = text.split('\n')
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    if (!line.trim() || line.trim().startsWith('#')) continue
    if (/^\s/.test(line)) continue
    const m = line.match(/^([A-Za-z_][A-Za-z0-9_-]*)\s*:\s*(.*)$/)
    if (!m) continue
    const [, key, raw] = m
    // Commento in coda (`sha: abc   # nota`) fuori dagli apici: YAML lo ignora, noi pure.
    const value = (/^['"]/.test(raw.trim()) ? raw.trim() : raw.trim().replace(/\s+#.*$/, '')).trim()
    if (value === '>-' || value === '>' || value === '|' || value === '|-') {
      const block = []
      while (i + 1 < lines.length && (/^\s{2,}\S/.test(lines[i + 1]) || !lines[i + 1].trim())) {
        block.push(lines[i + 1].trim())
        i += 1
      }
      out[key] = block.join(' ').replace(/\s+/g, ' ').trim()
    } else if (value.startsWith('[') && value.endsWith(']')) {
      out[key] = value.slice(1, -1).split(',').map(v => v.trim().replace(/^["']|["']$/g, '')).filter(Boolean)
    } else if (value === '') {
      // blocco annidato (capabilities): lo leggiamo piatto, chiave per chiave indentata
      const nested = {}
      while (i + 1 < lines.length && (/^\s{2,}\S/.test(lines[i + 1]) || !lines[i + 1].trim())) {
        const sub = lines[i + 1].trim()
        const sm = sub.match(/^([A-Za-z_][A-Za-z0-9_-]*)\s*:\s*(.*)$/)
        if (sm) {
          const sv = sm[2].trim()
          nested[sm[1]] = sv.startsWith('[') && sv.endsWith(']')
            ? sv.slice(1, -1).split(',').map(v => v.trim().replace(/^["']|["']$/g, '')).filter(Boolean)
            : sv.replace(/^["']|["']$/g, '')
        }
        i += 1
      }
      out[key] = nested
    } else {
      out[key] = value.replace(/^["']|["']$/g, '')
    }
  }
  return out
}

function validate(rows) {
  const errors = []
  const seen = new Set()
  for (const { id, data, text } of rows) {
    const at = `catalog/${id}.yaml`
    if (!data.name) errors.push(`${at}: manca name`)
    else if (data.name !== id) errors.push(`${at}: name «${data.name}» diverso dal file`)
    if (!data.repo || !/^https:\/\/github\.com\//.test(data.repo)) errors.push(`${at}: repo non GitHub`)
    if (!data.sha || !/^[0-9a-f]{40}$/.test(String(data.sha))) errors.push(`${at}: sha deve essere 40 hex`)
    if (!data.description || String(data.description).length < 40) errors.push(`${at}: description troppo corta (min 40)`)
    if (!data.maintainer) errors.push(`${at}: manca maintainer`)
    if (!TIERS.has(String(data.tier))) errors.push(`${at}: tier «${data.tier}» non ammesso`)
    if (!data.category) errors.push(`${at}: manca category`)
    if (seen.has(id)) errors.push(`${at}: duplicato`)
    seen.add(id)
    for (const re of SECRETS) if (re.test(text)) errors.push(`${at}: sembra contenere un segreto (${re})`)
  }
  return errors
}

// Un catalogo vuoto è legittimo: nessuna voce da offrire, e la vetrina resta vuota.
const files = existsSync(CATALOG) ? readdirSync(CATALOG).filter(f => f.endsWith('.yaml')) : []
const rows = files
  .map(file => {
    const text = readFileSync(join(CATALOG, file), 'utf8')
    return { id: file.replace(/\.yaml$/, ''), data: parseYaml(text), text }
  })

const problems = validate(rows)
if (problems.length) {
  console.error(problems.join('\n'))
  process.exit(1)
}

const entries = rows.map(({ id, data }) => ({
  name: data.name ?? id,
  identifier: `${ORG}/${REPO}/${id}`,
  tier: data.tier,
  description: data.description,
  overview: String(data.description).split('. ')[0] ?? '',
  category: data.category,
  maintainer: data.maintainer,
  repo: data.repo,
  docsUrl: data.docs_url ?? null,
  version: data.version ?? '',
  platforms: data.platforms ?? [],
  capabilities: {
    providesTools: data.capabilities?.provides_tools ?? [],
    providesHooks: data.capabilities?.provides_hooks ?? [],
    providesMiddleware: data.capabilities?.provides_middleware ?? [],
    requiresEnv: data.capabilities?.requires_env ?? []
  }
}))

mkdirSync(join(ROOT, 'dist'), { recursive: true })
writeFileSync(join(ROOT, 'dist', 'plugins.json'), JSON.stringify(entries, null, 2))
writeFileSync(join(ROOT, 'dist', 'skills.json'), '[]')
console.log(`dist/plugins.json: ${entries.length} plugin`)
for (const e of entries) console.log(` - ${e.identifier} (${e.tier}) ${e.description.slice(0, 60)}…`)
