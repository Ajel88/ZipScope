const fs = require('node:fs')
const { createHash } = require('node:crypto')
const read = (name) =>
  fs
    .readFileSync(name, 'utf8')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
const page = read('template.html')
  .replace('/*CORE*/', () => read('core.js'))
  .replace('/*UI*/', () => read('ui.js'))
const script = page.split('<script>')[1].split('</script>')[0]
const digest = createHash('sha256').update(script).digest('base64')
fs.writeFileSync('ZipScope.html', page.replace('BUILD_DIGEST', digest))
