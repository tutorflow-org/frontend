import { build } from 'vite'
import { writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

const [bundle] = await build({
  configFile: false,
  logLevel: 'error',
  plugins: [
    {
      name: 'practice-bank',
      transform: (code, id) =>
        id.endsWith('/designbook/demo/exam.ts')
          ? code + "\nexport {questions} from '../study'; export {variants} from './variants'"
          : null,
    },
  ],
  build: {
    write: false,
    lib: { entry: 'src/designbook/demo/exam.ts', formats: ['es'] },
    target: 'esnext',
    minify: false,
  },
})
const { questions, sampleById, variants } = await import(
  'data:text/javascript;base64,' + Buffer.from(bundle.output[0].code).toString('base64')
)
const catalog = {
  questions: [...questions, ...sampleById.values()],
  variants: variants.map((v) => ({ id: v.id, title: v.title, items: v.tasks.map((q) => q.id) })),
}
if (new Set(catalog.questions.map((q) => q.id)).size !== catalog.questions.length)
  throw Error('Повтор идентификатора')
export { catalog }
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  await writeFile(pathToFileURL(process.argv[2]), JSON.stringify(catalog, null, 2) + '\n')
  console.log(catalog.questions.length, 'заданий')
}
