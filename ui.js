const $ = (id) => document.getElementById(id)
let files = [],
  sample = true,
  active,
  page,
  filtered = [],
  busy = false
const fmt = (n) => n.toLocaleString('en-US')
function size(n) {
  const i = Math.min(4, Math.max(0, Math.floor(Math.log2(n || 1) / 10)))
  return +(n / 1024 ** i).toFixed(2) + ' ' + ['B', 'KiB', 'MiB', 'GiB', 'TiB'][i]
}
const sum = (a) => a.reduce((s, f) => s + f.size, 0)
function loadFiles(list, isDemo) {
  if (!list.length) return alert('The folder has no visible files.')
  sample = isDemo
  $('walkthrough').hidden = !sample
  files = list
    .map((file) => {
      const full = file.webkitRelativePath || file.name,
        path = full.slice(full.indexOf('/') + 1),
        group = classify(path)
      return { file, path, group, size: file.size, on: group === 0 }
    })
    .sort((a, b) => b.size - a.size)
  $('root').textContent = (list[0].webkitRelativePath || list[0].name).split('/')[0]
  $('mode').textContent = sample ? 'Demo project' : 'Local folder'
  $('export').textContent = sample ? 'Download demo ZIP ↓' : 'Download ZIP ↓'
  $('message').textContent = ''
  render()
}
function demo() {
  const fixture = {
    'README.md': '# Orbit\nSample project for ZipScope.',
    'src/index.js': 'import "../dist/theme.js"; console.log("Orbit")',
    'dist/theme.js': 'console.log("theme loaded")',
    'package.json': '{"name":"orbit","private":true}',
    'assets/sample.bin': 1200000,
    'node_modules/example/sample.bin': 7200000,
    'dist/bundle.bin': 2900000,
    '.git/sample.bin': 1700000,
    '.env': 'SAMPLE_SETTING=example-only',
    'private.pem': 'Demo placeholder',
  }
  loadFiles(
    Object.entries(fixture).map(
      ([p, v]) => new File([typeof v === 'number' ? new Uint8Array(v) : v], 'orbit-demo/' + p),
    ),
    true,
  )
}
function handoff(chosen, flags) {
  const paths = new Set(chosen.map((f) => f.path.toLowerCase()))
  const lines = ['Included ' + fmt(chosen.length) + ' files (' + size(sum(chosen)) + ').']
  const has = (re) => [...paths].some((p) => re.test(p))
  if (!has(/^readme(\.|$)/)) lines.push('No top-level README. Add setup instructions.')
  if (paths.has('package.json')) {
    const locks = [
      'package-lock.json',
      'pnpm-lock.yaml',
      'yarn.lock',
      'bun.lock',
      'bun.lockb',
    ].filter((n) => paths.has(n))
    lines.push(
      locks.length
        ? 'Node project with ' + locks.join(', ') + '.'
        : 'Node project without a recognized root lockfile. Dependency versions may vary.',
    )
  } else if (has(/\.[jt]sx?$/))
    lines.push('JS or TS files without a root package.json. Check whether one is needed.')
  if (paths.has('cargo.toml')) lines.push('Rust project. The recipient may need Cargo.')
  if (has(/^(requirements.*\.txt|pyproject\.toml)$/))
    lines.push('Python dependency instructions are included in the project metadata.')
  if (files.some((f) => !f.on && /^\.env($|\.(local|development|production))$/i.test(f.path)))
    lines.push(
      paths.has('.env.example')
        ? 'Local environment omitted. Review .env.example for required settings.'
        : 'Local environment omitted. Explain required settings separately.',
    )
  if (files.some((f) => !f.on && f.group === 1))
    lines.push('Some dependencies were omitted. Install them from trusted sources.')
  if (flags) lines.push('Warning — ' + flags + ' flagged files included. Review before sharing.')
  $('note').value = lines.join('\n')
}
let revision = 0,
  feedback
function render() {
  revision++
  $('audit').disabled = busy
  $('findings').textContent =
    'Reads selected JS and TS files locally to spot missing relative imports.'
  const total = sum(files),
    chosen = files.filter((f) => f.on),
    bytes = sum(chosen),
    flags = chosen.filter((f) => f.group === 4).length
  const pct = total ? (bytes / total) * 100 : 0
  $('ratio').textContent = (pct > 0 && pct < 1 ? '<1' : Math.round(pct)) + '%'
  $('ring').style.background = 'conic-gradient(#dafa86 ' + pct + '%,#544d7b 0)'
  for (const button of document.querySelectorAll('[data-pack]')) {
    button.disabled = busy
    button.setAttribute(
      'aria-pressed',
      files.every((f) => f.on === preset(f, button.dataset.pack)),
    )
  }
  $('selected').disabled = busy || !chosen.length
  $('browse').disabled = busy
  $('original').textContent = size(total) + ' · ' + fmt(files.length) + ' files'

  if ($('total').textContent !== size(bytes)) {
    $('total').classList.remove('changed')
    void $('total').offsetWidth
    $('total').classList.add('changed')
    $('total').textContent = size(bytes)
  }
  if (!busy) resetButton()

  $('saving').textContent =
    (total ? +(100 - (100 * bytes) / total).toFixed(1) : 0) + '% smaller by file content'
  $('included').textContent = fmt(chosen.length)
  $('excluded').textContent = fmt(files.length - chosen.length)
  $('flags').textContent = flags
  $('export').disabled = busy || !chosen.length
  $('bar').replaceChildren()
  $('categories').replaceChildren()
  groups.forEach(([title, hint, color], i) => {
    const a = files.filter((f) => f.group === i),
      n = a.filter((f) => f.on).length,
      b = sum(a)
    if (b) {
      const segment = document.createElement('button')
      segment.disabled = busy
      segment.onclick = () => btn.click()
      segment.setAttribute('aria-label', 'Inspect ' + title)
      segment.style.background = color
      segment.style.width = (b / total) * 100 + '%'
      segment.title = title + ' · ' + size(b)
      $('bar').append(segment)
    }
    const row = document.createElement('div')
    row.className = 'line item'
    row.innerHTML =
      '<label><input type="checkbox"><span class="dot" style="background:' +
      color +
      '"></span><span><b>' +
      title +
      '</b><small>' +
      hint +
      '</small></span></label><button class="link">' +
      size(b) +
      ' ›</button>'
    const box = row.querySelector('input'),
      btn = row.querySelector('button')
    box.checked = n > 0 && n === a.length
    box.indeterminate = n > 0 && n < a.length
    box.disabled = !a.length || busy
    box.onchange = () => {
      a.forEach((f) => (f.on = box.checked))
      render()
    }
    btn.disabled = !a.length || busy
    btn.setAttribute('aria-label', 'Review ' + title + ' · ' + size(b))
    btn.onclick = () => {
      active = a
      $('title').textContent = title
      $('search').value = ''
      filter()
      $('review').showModal()
    }
    $('categories').append(row)
  })
  handoff(chosen, flags)
}
function filter() {
  page = 0
  filtered = active.filter((f) => f.path.toLowerCase().includes($('search').value.toLowerCase()))
  draw()
}
function draw() {
  $('list').replaceChildren()
  $('list').scrollTop = 0
  const start = page * 100
  filtered.slice(start, start + 100).forEach((f) => {
    const row = document.createElement('div')
    row.className = 'line'
    row.innerHTML = '<label><input type="checkbox"></label><small>' + size(f.size) + '</small>'
    row.firstChild.append(f.path)
    const box = row.querySelector('input')
    box.checked = f.on
    box.onchange = () => {
      f.on = box.checked
      render()
    }
    $('list').append(row)
  })
  $('prev').disabled = !page
  $('next').disabled = start + 100 >= filtered.length
  $('count').textContent = filtered.length
    ? start + 1 + '–' + Math.min(start + 100, filtered.length) + ' of ' + fmt(filtered.length)
    : 'No matches'
}
$('prev').onclick = () => {
  page--
  draw()
}
$('next').onclick = () => {
  page++
  draw()
}
$('done').onclick = () => $('review').close()
$('search').oninput = filter
$('reset').onclick = () => {
  files.forEach((f) => (f.on = f.group === 0))
  render()
}
$('choose').onclick = () => $('folder').click()
$('folder').onchange = (e) => {
  loadFiles(Array.from(e.target.files), false)
  e.target.value = ''
}
$('demo').onclick = demo
$('copy').onclick = async () => {
  $('note').select()
  try {
    await navigator.clipboard.writeText($('note').value)
    $('copy').textContent = 'Copied'
  } catch {
    $('copy').textContent = 'Press Ctrl+C'
  }
  setTimeout(() => ($('copy').textContent = 'Copy note'), 1800)
}

function resetButton() {
  clearTimeout(feedback)
  const btn = $('export')
  btn.dataset.state = 'idle'
  btn.style.removeProperty('--progress')
  btn.textContent = sample ? 'Download demo ZIP ↓' : 'Download ZIP ↓'
}
$('export').onclick = async () => {
  const chosen = files.filter((f) => f.on)
  if (
    chosen.some((f) => f.group === 4) &&
    !confirm('Flagged files are selected. Include them in the ZIP?')
  )
    return

  resetButton()
  const button = $('export')
  let prepared = false
  button.dataset.state = 'working'
  button.textContent = 'Packing…'
  busy = true
  const lock = () => {
    for (const id of ['choose', 'demo', 'reset']) $(id).disabled = busy
    render()
  }
  lock()
  try {
    $('message').textContent = 'Preparing ZIP…'
    const blob = await archive(chosen, (n) => {
      const percent = Math.floor((n / chosen.length) * 100)
      if (button.dataset.percent !== String(percent) || n === 1) {
        button.dataset.percent = percent
        button.style.setProperty('--progress', n / chosen.length)
        button.textContent = 'Packing ' + percent + '%'
      }
      if (n % 50 === 0) $('message').textContent = 'Packed ' + n + ' of ' + chosen.length
    })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = $('root').textContent + '-share.zip'
    link.click()
    prepared = true
    setTimeout(() => URL.revokeObjectURL(link.href), 60000)
    $('message').textContent = 'ZIP prepared · ' + size(blob.size)
  } catch (e) {
    $('message').textContent = e.message
  } finally {
    busy = false
    lock()
    if (prepared) {
      button.dataset.state = 'done'
      button.textContent = '✓ ZIP ready'
      feedback = setTimeout(resetButton, 1900)
    }
  }
}
function preset(f, mode) {
  return f.group === 0 || (mode === 'build' && f.group === 2) || (mode === 'all' && f.group !== 4)
}
for (const button of document.querySelectorAll('[data-pack]'))
  button.onclick = () => {
    files.forEach((f) => (f.on = preset(f, button.dataset.pack)))
    render()
  }

$('selected').onclick = () => {
  active = files.filter((f) => f.on)
  $('title').textContent = 'Selected at opening'
  $('search').value = ''
  filter()
  $('review').showModal()
}
$('browse').onclick = () => {
  active = files
  $('title').textContent = 'All files'
  $('search').value = ''
  filter()
  $('review').showModal()
}
demo()
$('audit').onclick = async () => {
  const id = revision
  if (sample) $('walkthrough').hidden = true
  $('audit').disabled = true
  $('findings').textContent = 'Checking…'
  try {
    const { restore, scanned, skipped, issues, limited } = await inspectImports(files)
    if (id !== revision) return
    $('findings').style.whiteSpace = 'pre-line'
    $('findings').textContent =
      'Checked ' +
      scanned +
      ' files · ' +
      skipped +
      ' skipped · ' +
      issues.length +
      ' possible issues' +
      (limited ? ' (stopped at 50)' : '') +
      '\n' +
      issues.join('\n')
    if (
      sample &&
      !issues.length &&
      scanned &&
      files.some((f) => f.path === 'dist/theme.js' && f.on) &&
      files.some((f) => f.path === 'dist/bundle.bin' && !f.on)
    )
      $('findings').textContent = 'The theme script is included. The 2.9 MB bundle stays out.'
    if (restore.length) {
      const fix = document.createElement('button')
      fix.className = 'link'
      fix.textContent = 'Include referenced build files (' + restore.length + ') and recheck'
      fix.onclick = () => {
        if (!confirm('Include these files?\n' + restore.join('\n'))) return
        for (const f of files) if (restore.includes(f.path)) f.on = true
        render()
        $('audit').click()
      }
      $('findings').append(fix)
    }
  } catch (e) {
    if (id === revision) $('findings').textContent = e.message
  } finally {
    if (id === revision) $('audit').disabled = false
  }
}

$('tryDemo').onclick = () => {
  $('audit').click()
  $('findings').scrollIntoView({ block: 'center' })
}
