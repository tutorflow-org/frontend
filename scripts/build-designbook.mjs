// An independent, offline reference. Never emit the catalogue into the app's dist/.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import react from '@vitejs/plugin-react'
import { build } from 'vite'
const result = await build({
  configFile: false,
  publicDir: false,
  plugins: [react()],
  define: {
    'import.meta.env.BOOK_MODE': 'true',
    'import.meta.env.VITE_PRODUCT_NAME': '"Fenloop"',
    'process.env.NODE_ENV': '"production"',
  },
  build: {
    write: false,
    cssCodeSplit: false,
    assetsInlineLimit: Infinity,
    lib: { entry: 'src/designbook/main.tsx', formats: ['iife'], name: 'FenloopBook' },
  },
})
const { output } = Array.isArray(result) ? result[0] : result
const js = output.find((x) => x.type === 'chunk' && x.isEntry)
const css = output.find((x) => x.fileName.endsWith('.css'))
if (!js || !css || output.length !== 2) throw Error('Проверьте состав автономной сборки')
const template = await readFile('designbook.html', 'utf8')
const logo = (await readFile('public/fenloop/fenloop.svg')).toString('base64')
const doc = template
  .replace('</head>', () => '<style>' + css.source + '</style></head>')
  .replace(
    /<script type="module".*?<\/script>/,
    () =>
      '<script>' +
      js.code
        .replaceAll('/fenloop/fenloop.svg', 'data:image/svg+xml;base64,' + logo)
        .replace(/<\/script/gi, '<\\/script') +
      '</script>',
  )
await mkdir('dist-designbook', { recursive: true })
await writeFile('dist-designbook/index.html', doc)
await writeFile(
  'dist-designbook/Fenloop-cabinets.html',
  doc.replace('<html ', '<html data-start="tutor/home" '),
)
console.log('Готово → dist-designbook/index.html и dist-designbook/Fenloop-cabinets.html')
