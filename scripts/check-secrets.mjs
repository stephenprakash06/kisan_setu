// Fails if a secret Supabase key or a committed .env file is found. Runs locally and in CI.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const root = process.cwd()
const skipDirs = new Set(['node_modules', '.git', 'dist', '.temp', '.branches'])
const skipFiles = new Set(['package-lock.json', 'check-secrets.mjs'])
const problems = []

function jwtRole(token) {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(Buffer.from(part, 'base64').toString('utf8')).role ?? null
  } catch {
    return null
  }
}

function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (skipDirs.has(name)) continue
    const full = join(dir, name)
    const info = statSync(full)
    if (info.isDirectory()) {
      walk(full)
      continue
    }
    if (skipFiles.has(name) || info.size > 2_000_000) continue
    const rel = relative(root, full)
    // Real .env files must never be present in a checkout or CI run.
    if (/^\.env/.test(name) && name !== '.env.example' && process.env.CI) {
      problems.push(`${rel}: environment file present in CI`)
    }
    let text
    try {
      text = readFileSync(full, 'utf8')
    } catch {
      continue
    }
    if (/sb_secret_[A-Za-z0-9_-]{8,}/.test(text)) problems.push(`${rel}: Supabase secret key`)
    for (const m of text.matchAll(/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g)) {
      if (jwtRole(m[0]) === 'service_role') problems.push(`${rel}: service-role JWT`)
    }
  }
}

walk(root)
if (problems.length) {
  console.error('Secret check failed:\n' + problems.map((p) => ' - ' + p).join('\n'))
  process.exit(1)
}
console.log('Secret check passed.')
