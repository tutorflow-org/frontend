// Проверяет связи в исходном коде, а не доступность сервера или выполнение всех ветвей.
// Сначала сверяйте schema.d.ts с бэкендом через npm run api:check.
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const source = join(root, 'src')
const config = ts.readConfigFile(join(root, 'tsconfig.json'), ts.sys.readFile)
const { options } = ts.parseJsonConfigFileContent(config.config, ts.sys, root)
// В граф модулей попадают лендинг, обычные и лениво загружаемые разделы кабинетов.
// Отдельные точки входа тестов и дизайн-бука не должны засчитывать вызовы.
const program = ts.createProgram([join(source, 'entry.ts')], options)
const checker = program.getTypeChecker()
const schema = program.getSourceFile(join(source, 'api/schema.d.ts'))
const paths = schema?.statements.find(
  (s) => ts.isInterfaceDeclaration(s) && s.name.text === 'paths',
)
if (!paths) throw Error('Нет интерфейса paths в src/api/schema.d.ts')
const operations = new Map()
for (const path of paths.members) {
  for (const method of path.type.members) {
    if (!ts.isIndexedAccessTypeNode(method.type)) continue
    const key = method.name.text.toUpperCase() + ' ' + path.name.text
    operations.set(key, { name: method.type.indexType.literal.text, callers: new Set() })
  }
}
if (!operations.size) throw Error('Не найдены операции OpenAPI')

function visit(node, inspect) {
  inspect(node)
  ts.forEachChild(node, (child) => visit(child, inspect))
}

const callers = new Map()
function track(expression, file) {
  // Разрешаем конкретный метод через TypeScript. get, save, change и др. совпадают
  // по названию в разных модулях. Выбор загрузчика в форме бывает условным.
  if (ts.isParenthesizedExpression(expression)) return track(expression.expression, file)
  if (ts.isConditionalExpression(expression)) {
    track(expression.whenTrue, file)
    track(expression.whenFalse, file)
    return
  }
  for (const signature of checker.getTypeAtLocation(expression).getCallSignatures()) {
    const fn = signature.declaration
    if (!fn || !relative(source, fn.getSourceFile().fileName).startsWith('api' + sep)) continue
    if (!callers.has(fn)) callers.set(fn, new Set())
    callers.get(fn).add(file)
  }
}

const clients = []
const linksInView = new Map()
for (const file of program.getSourceFiles()) {
  if (file.isDeclarationFile) continue
  const path = relative(source, file.fileName)
  if (path.startsWith('..' + sep)) continue
  if (path.startsWith('api' + sep)) clients.push(file)
  else if (!path.startsWith('designbook' + sep)) {
    visit(file, (node) => {
      if (ts.isCallExpression(node)) track(node.expression, file)
      if (
        ts.isJsxAttribute(node) &&
        node.name.text === 'href' &&
        node.initializer &&
        ts.isJsxExpression(node.initializer)
      ) {
        const expr = node.initializer.expression
        if (expr && ts.isPropertyAccessExpression(expr)) {
          if (!linksInView.has(file)) linksInView.set(file, new Set())
          linksInView.get(file).add(expr.name.text)
        }
      }
    })
  }
}

function register(key, node, link) {
  const operation = operations.get(key)
  if (!operation) throw Error('В API-клиенте остался путь вне схемы: ' + key)
  // Запись Write.send и постраничное чтение могут находиться внутри метода.
  // Вызов одной только фабрики workspaceApi не подтверждает использование метода.
  for (let fn = node.parent; fn; fn = fn.parent) {
    if (ts.isFunctionDeclaration(fn) && fn.name?.text === 'workspaceApi') break
    for (const file of callers.get(fn) ?? []) {
      if (!link || linksInView.get(file)?.has(link)) {
        operation.callers.add(relative(root, file.fileName))
        operation.link = !!link
      }
    }
  }
}

for (const file of clients) {
  visit(file, (node) => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const { expression, name } = node.expression
      if (!ts.isIdentifier(expression) || expression.text !== 'http' || name.text === 'use') return
      const path = node.arguments[0]
      if (!path || !ts.isStringLiteralLike(path))
        throw Error('Укажите явный путь ' + node.getText())
      register(name.text + ' ' + path.text, node)
    }
    // Публичные отчёты открываются браузером по ссылке без HTTP-клиента.
    if (ts.isSatisfiesExpression(node) && ts.isStringLiteral(node.expression)) {
      const path = node.expression.text
      if (path.startsWith('/api/shared-reports/')) {
        register('GET ' + path, node, path.endsWith('/pdf') ? 'pdf' : 'page')
      }
    }
  })
}

let missing = 0
let links = 0
for (const [key, { name, callers, link }] of operations) {
  if (!callers.size) {
    console.error('Нет вызова из приложения:', name, key)
    missing++
  } else {
    if (link) links++
    if (process.argv.includes('--verbose')) console.log(name, key, '→', [...callers].join(', '))
  }
}
console.log(
  'OpenAPI:',
  operations.size,
  'HTTP:',
  operations.size - missing - links,
  'Ссылки:',
  links,
  'Не найдено:',
  missing,
)
if (missing) process.exitCode = 1
