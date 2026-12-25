import { Component, type ErrorInfo, type ReactNode } from 'react'
import { t } from '../i18n'

interface Props {
  children: ReactNode
  area: string // what failed, in the message ("Chart", "Market overview")
  resetKey?: string // a change (another symbol, timeframe…) tries again by itself
  onClose?: () => void // panes: a button to close the failed part
  className?: string
  reload?: boolean // the whole app is inside: a button to start the page again
}
interface State {
  error: Error | null
  key: string | undefined
}

// Keeps a crash inside the part that failed: without it, one error unmounted the whole window (dark grey screen).
// React offers error catching only in class components.
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, key: this.props.resetKey }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error }
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.resetKey !== state.key ? { error: null, key: props.resetKey } : null
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(`[${this.props.area}]`, error, info.componentStack)
  }

  render(): ReactNode {
    const { error } = this.state
    if (!error) return this.props.children
    return (
      <div className={'crash-box ' + (this.props.className ?? '')} role="alert">
        <b>{t('crashTitle').replace('{area}', this.props.area)}</b>
        <code>{error.message}</code>
        <div className="crash-actions">
          <button type="button" onClick={() => this.setState({ error: null })}>
            {t('crashRetry')}
          </button>
          {this.props.onClose && (
            <button type="button" onClick={this.props.onClose}>
              {t('crashClose')}
            </button>
          )}
          {this.props.reload && (
            <button type="button" onClick={() => window.location.reload()}>
              {t('crashReload')}
            </button>
          )}
        </div>
      </div>
    )
  }
}
