import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const serverEntryPath = path.resolve('dist/server/server.js')
const clientDir = path.resolve('dist/client')
const outputPath = path.join(clientDir, 'index.html')

const serverEntry = await import(pathToFileURL(serverEntryPath).href)
const handler = serverEntry.default?.fetch

if (typeof handler !== 'function') {
  throw new TypeError(`Expected ${serverEntryPath} to export a default fetch handler`)
}

const response = await handler(new Request('https://cost-estimator.local/'))

if (!response.ok) {
  throw new Error(`Failed to prerender /: ${response.status} ${response.statusText}`)
}

const html = await response.text()

await mkdir(clientDir, { recursive: true })
await writeFile(outputPath, html)

console.log(`Prerendered ${path.relative(process.cwd(), outputPath)}`)
