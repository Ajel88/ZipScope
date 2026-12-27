const test = require('node:test')
const assert = require('node:assert/strict')
const { classify, archive, inspectImports } = require('./core')
const row = (path, text = '', on = true) => ({ path, file: new File([text], path), on })
test('file categories and privacy priority', () => {
  for (const [i, list] of [
    ['src/a.ts', 'README.md', 'package.json'],
    ['node_modules/a/index.js', '.venv/lib/x'],
    ['dist/a', 'target/b'],
    ['.git/config', 'app.log'],
    ['.env', '.ENV.local', 'dist/.npmrc', 'node_modules/test/key.pem', 'data.sqlite'],
  ].entries())
    for (const p of list) assert.equal(classify(p), i, p)
})
test('recipient sees an omitted import until restored', async () => {
  const a = [
    row('src/main.js', 'import "../dist/theme.js"; import x from "./lib";'),
    row('dist/theme.js', '', false),
    row('src/lib/index.ts'),
  ]
  assert.deepEqual((await inspectImports(a)).issues, ['src/main.js → excluded dist/theme.js'])
  assert.deepEqual((await inspectImports(a)).restore, ['dist/theme.js'])
  a[1].on = true
  assert.deepEqual((await inspectImports(a)).issues, [])
})
test('archive limits and path validation', async () => {
  for (const p of ['../a', '/a', 'a\\b', 'a/CON', 'x/./a', 'a:stream'])
    await assert.rejects(archive([row(p)]))
  await assert.rejects(archive([row('A'), row('a')]))
  await assert.rejects(archive([]))
  await assert.rejects(archive([{ file: { size: 513 * 1024 ** 2 } }]))
})
test('ZIP round trip using Python standard library', async () => {
  const zip = await archive([
    row('src/雨.js', 'hello'),
    row('empty'),
    row('binary', new Uint8Array([255, 0, 1])),
  ])
  const r = require('node:child_process').spawnSync(
    'python',
    [
      '-c',
      [
        'import sys,io,zipfile',
        'z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()))',
        'assert z.testzip() is None and len(z.namelist())==3',
        'assert z.read("src/雨.js")==b"hello" and z.read("empty")==b""',
        'assert z.read("binary")==bytes([255,0,1])',
      ].join('\n'),
    ],
    { input: Buffer.from(await zip.arrayBuffer()) },
  )
  assert.equal(r.status, 0, String(r.stderr))
})
test('standalone script compiles and includes all referenced controls', () => {
  const html = require('node:fs').readFileSync('ZipScope.html', 'utf8')
  const script = html.split('<script>')[1].split('</script>')[0]
  new Function(script)
  for (const [, id] of script.matchAll(/\$\('([^']+)'\)/g))
    assert.ok(html.includes('id="' + id + '"'), id)
})
test('never suggest restoring flagged files', async () => {
  const a = [row('main.js', 'import "./dist/.env"'), row('dist/.env', '', false)]
  const result = await inspectImports(a)
  assert.equal(result.issues.length, 1)
  assert.deepEqual(result.restore, [])
})

test('standalone content policy permits the bundled script only', () => {
  const page = require('node:fs').readFileSync('ZipScope.html', 'utf8').replace(/\r\n/g, '\n')
  const js = page.split('<script>')[1].split('</script>')[0]
  const digest = require('node:crypto').createHash('sha256').update(js).digest('base64')
  assert.ok(page.includes("script-src 'sha256-" + digest + "'"))
  assert.ok(page.includes("connect-src 'none'"))
})
