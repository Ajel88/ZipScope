const groups = [
  ['Project files', 'Source, assets and unmatched files', '#6752de'],
  ['Dependencies', 'Installed packages and environments', '#b7acf8'],
  ['Build output', 'Generated bundles and binaries', '#f3ad54'],
  ['Local data', 'Git history, caches and logs', '#65b5a8'],
  ['Review first', 'Possible credentials or private data', '#ee6b59'],
]
function classify(path) {
  const parts = path.toLowerCase().split('/'),
    name = parts.pop()
  const has = (list) => parts.some((p) => list.split(' ').includes(p))
  if (
    has('.ssh .aws .gnupg .azure .kube secrets') ||
    /^(\.env($|\.)|\.npmrc$|\.netrc$|\.pypirc$|\.git-credentials$|id_(rsa|dsa|ecdsa|ed25519)|credentials|service[-_]?account|secrets?\.|terraform\.tfstate)/.test(
      name,
    ) ||
    /\.(key|pem|p12|pfx|jks|kdbx|sqlite3?|db|sql|ovpn)$/.test(name)
  )
    return 4
  if (
    has('.git .hg .svn .idea .vscode .cache __pycache__ .pytest_cache .turbo coverage') ||
    /^(\.ds_store|thumbs\.db|desktop\.ini|.*\.(log|tmp|pyc))$/.test(name)
  )
    return 3
  if (has('node_modules .venv venv vendor bower_components')) return 1
  if (has('dist build target .next .nuxt out .gradle .parcel-cache')) return 2
  return 0
}
const crcTable = Uint32Array.from({ length: 256 }, (_, i) => {
  for (let j = 0; j < 8; j++) i = (i >>> 1) ^ (i & 1 ? 0xedb88320 : 0)
  return i
})
// ZIP32 with stored entries, UTF-8 paths and local timestamps.
async function archive(files, progress = () => {}) {
  if (
    !files.length ||
    files.length > 65000 ||
    files.reduce((n, f) => n + f.file.size, 0) > 512 * 1024 ** 2
  )
    throw Error('Select 1–65,000 files totaling at most 512 MiB.')
  const names = new Set(),
    body = [],
    directory = []
  let offset = 0,
    length = 0
  for (const { path, file } of files) {
    const key = path.normalize().toLowerCase(),
      name = new TextEncoder().encode(path)
    if (
      names.has(key) ||
      name.length > 65535 ||
      path
        .split('/')
        .some(
          (s) => !s || /[. ]$|[<>:"\\|?*\x00-\x1f]|^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(s),
        )
    )
      throw Error('Duplicate or unsupported ZIP path: ' + path)
    names.add(key)
    const data = new Uint8Array(await file.arrayBuffer())
    if (data.length !== file.size) throw Error('File changed. Choose the folder again.')
    let crc = 0xffffffff
    for (let i = 0; i < data.length; i++) crc = (crc >>> 8) ^ crcTable[(crc ^ data[i]) & 255]
    const d = new Date(file.lastModified || Date.now())
    const h = new DataView(new ArrayBuffer(30))
    h.setUint32(0, 0x04034b50, true)
    h.setUint16(4, 20, true)
    h.setUint16(6, 0x800, true)
    h.setUint16(10, (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), true)
    h.setUint16(
      12,
      ((Math.max(1980, Math.min(2107, d.getFullYear())) - 1980) << 9) |
        ((d.getMonth() + 1) << 5) |
        d.getDate(),
      true,
    )
    h.setUint32(14, ~crc, true)
    h.setUint32(18, data.length, true)
    h.setUint32(22, data.length, true)
    h.setUint16(26, name.length, true)
    const entry = new DataView(new ArrayBuffer(46))
    entry.setUint32(0, 0x02014b50, true)
    entry.setUint16(4, 20, true)
    new Uint8Array(entry.buffer, 6, 26).set(new Uint8Array(h.buffer, 4, 26))
    entry.setUint32(42, offset, true)
    body.push(h, name, new Blob([data]))
    directory.push(entry, name)
    offset += 30 + name.length + data.length
    length += 46 + name.length
    if (offset + length + 22 >= 2 ** 32) throw Error('Too many long file names.')
    progress(names.size)
  }
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(8, files.length, true)
  end.setUint16(10, files.length, true)
  end.setUint32(12, length, true)
  end.setUint32(16, offset, true)
  return new Blob([...body, ...directory, end], { type: 'application/zip' })
}
if (typeof module !== 'undefined') module.exports = { classify, archive }

async function inspectImports(files) {
  const selected = new Set(files.filter((f) => f.on).map((f) => f.path))
  const all = new Set(files.map((f) => f.path))
  const issues = [],
    restore = new Set()
  let scanned = 0,
    skipped = 0,
    bytes = 0
  for (const { path, file, on } of files) {
    if (!on || !/\.[cm]?[jt]sx?$/i.test(path)) continue
    if (file.size > 1024 ** 2 || bytes + file.size > 20 * 1024 ** 2 || scanned >= 2000) {
      skipped++
      continue
    }
    bytes += file.size
    scanned++
    const source = await file.text()
    const pattern =
      /\b(?:from\s*|import\s*(?:\(\s*)?|require\s*\(\s*)["'](\.{1,2}\/[^"'\r\n]{1,500})["']/g
    for (const [, ref] of source.matchAll(pattern)) {
      const parts = path.split('/').slice(0, -1)
      for (const p of ref.split(/[?#]/)[0].split('/')) {
        if (p === '..' && parts.length && parts.at(-1) !== '..') parts.pop()
        else if (p && p !== '.') parts.push(p)
      }
      const base = parts.join('/')
      const candidates = [base]
      for (const ext of ['js', 'jsx', 'ts', 'tsx', 'mjs', 'cjs', 'json'])
        candidates.push(base + '.' + ext, base + '/index.' + ext)
      if (!candidates.some((p) => selected.has(p))) {
        const omitted = candidates.find((p) => all.has(p))
        if (omitted && classify(omitted) === 2) restore.add(omitted)
        issues.push(path + ' → ' + (omitted ? 'excluded ' + omitted : 'unresolved ' + ref))
        if (issues.length >= 50)
          return { restore: [...restore], issues, scanned, skipped, limited: true }
      }
    }
  }
  return { restore: [...restore], issues, scanned, skipped }
}
if (typeof module !== 'undefined') module.exports.inspectImports = inspectImports
