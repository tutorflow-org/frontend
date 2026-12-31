import { expect, it } from 'vitest'

// Сверка перечня методов и путей. Обработку ответов проверяют тесты сценариев.
it('для каждой операции OpenAPI есть запрос клиента или прямая ссылка', () => {
  const sources = import.meta.glob('../src/api/*.ts', {
    query: '?raw',
    import: 'default',
    eager: true,
  }) as Record<string, string>
  const schema = sources['../src/api/schema.d.ts']!
  const routes = new Set<string>()
  let path = ''
  for (const line of schema.split('\n')) {
    const route = /^ {4}"(\/[^"]+)":/.exec(line)
    if (route) path = route[1]!
    const method = /^ {8}(\w+): operations\["\w+"\];/.exec(line)
    if (method) routes.add(method[1]!.toUpperCase() + ' ' + path)
  }
  const client = new Set<string>()
  for (const code of Object.values(sources)) {
    for (const match of code.matchAll(/http\.([A-Z]+)\(\s*'([^']+)'/g))
      client.add(match[1] + ' ' + match[2])
    for (const match of code.matchAll(/'(\/api\/shared-reports\/[^']+)' satisfies keyof paths/g))
      client.add('GET ' + match[1])
  }
  expect(routes.size).toBeGreaterThan(0)
  expect(client).toEqual(routes)
})
