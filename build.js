const fs = require('node:fs')
const read = (name) => fs.readFileSync(name, 'utf8').replace(/^\uFEFF/, '')
fs.writeFileSync(
  'ZipScope.html',
  read('template.html')
    .replace('/*CORE*/', () => read('core.js'))
    .replace('/*UI*/', () => read('ui.js')),
)
