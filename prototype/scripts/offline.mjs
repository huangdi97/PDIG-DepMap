// Produce an offline copy of the exact built mobile runtime. Keep source, assets and normal Vite outputs unchanged.
import { readFileSync, writeFileSync } from 'node:fs'
const root = new URL('../dist/client/', import.meta.url)
const read = (file) => readFileSync(new URL(file.replace(/^\//, ''), root))
const mime = { svg: 'image/svg+xml', png: 'image/png', woff2: 'font/woff2', woff: 'font/woff' }
function embed(file) {
  const type = mime[file.split('.').at(-1)]
  if (!type) throw new Error('Unsupported asset: ' + file)
  return 'data:' + type + ';base64,' + read(file).toString('base64')
}
let html = read('index.html').toString()
html = html.replace(
  /<link rel="icon" href="([^"]+)"\s*\/?>/,
  (_, file) => '<link rel="icon" href="' + embed(file) + '"/>',
)
html = html.replace(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g, (_, file) => {
  const css = read(file)
    .toString()
    .replace(/url\(["']?(\/assets\/[^'")]+)["']?\)/g, (_, url) => 'url(' + embed(url) + ')')
  return '<style>' + css + '</style>'
})
html = html.replace(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/g, (_, file) => {
  const assets = {}
  const js = read(file)
    .toString()
    .replace(/(["'`])(\/(?:assets\/[\w./-]+|earth\.png|silk\.png))\1/g, (_, quote, url) => {
      assets[url] ??= embed(url)
      return 'PDIG_ASSETS[' + JSON.stringify(url) + ']'
    })
  return (
    '<script type="module">const PDIG_ASSETS=' +
    JSON.stringify(assets) +
    ';' +
    js.replace(/<\/script/gi, '<\\/script') +
    '</script>'
  )
})
if (/(?:src|href)="\//.test(html) || !html.includes('data:image/png;base64,'))
  throw Error('Bundle is not self-contained')
writeFileSync(new URL('../PDIG-Prototype.html', root), html)
console.log('Wrote dist/PDIG-Prototype.html')
