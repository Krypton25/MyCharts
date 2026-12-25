import './assets/main.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { errorText } from '../../shared/values'

// In the desktop window the preload already gave window.api; in a browser (web client served by the local server)
// it is installed over HTTP first (lib/webApi.ts). App is loaded after, since some modules use window.api at once.
async function start(): Promise<void> {
  if (!('api' in window)) await (await import('./lib/webApi')).bootWeb()
  const [{ default: App }, { default: ErrorBoundary }] = await Promise.all([
    import('./App'),
    import('./components/ErrorBoundary')
  ])
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ErrorBoundary area="MyCharts" className="crash-app" reload>
        <App />
      </ErrorBoundary>
    </StrictMode>
  )
}
// A file of the app that does not load (phone on a bad network) would leave a blank page
start().catch((e: unknown) => {
  const root = document.getElementById('root')!
  const text = document.createElement('p')
  text.textContent = `MyCharts could not start: ${errorText(e)}`
  const button = document.createElement('button')
  button.textContent = 'Try again'
  button.addEventListener('click', () => window.location.reload())
  root.replaceChildren(text, button)
  root.className = 'crash-box crash-app'
})
