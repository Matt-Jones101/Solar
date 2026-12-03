import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import cesium from 'vite-plugin-cesium'

const HISTORICAL_EVENTS_FILE = fileURLToPath(
  new URL('./public/historical-events.json', import.meta.url)
)

// Lets the events dialog save its edits back into the repo while running the
// dev server. Built copies of the site have no such endpoint and fall back to
// downloading the file.
function historicalEventsSave(): Plugin {
  return {
    name: 'solar-historical-events-save',
    apply: 'serve',
    configureServer(server) {
      // Saving shouldn't reload the page the edit came from.
      server.watcher.unwatch(HISTORICAL_EVENTS_FILE)

      server.middlewares.use(
        '/api/historical-events',
        (request, response) => {
          if (request.method !== 'POST') {
            response.statusCode = 405
            response.end()
            return
          }

          let body = ''

          request.setEncoding('utf8')
          request.on('data', chunk => {
            body += chunk
          })
          request.on('end', async () => {
            try {
              const events = JSON.parse(body)

              if (
                !Array.isArray(events) ||
                events.some(event =>
                  typeof event?.id !== 'string' ||
                  typeof event?.title !== 'string'
                )
              ) {
                throw new Error('Expected a list of events')
              }

              await writeFile(
                HISTORICAL_EVENTS_FILE,
                JSON.stringify(events, null, 2) + '\n',
                'utf8'
              )

              response.statusCode = 204
              response.end()
            } catch (error) {
              response.statusCode = 400
              response.end(String(error))
            }
          })
        }
      )
    },
  }
}

export default defineConfig({
  plugins: [cesium(), historicalEventsSave()],
})
