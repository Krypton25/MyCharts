import LogoCredit from './LogoCredit'

// Thin bar under the charts (one for the whole grid). For now it only holds the link the logo service asks for.
function StatusBar(): React.JSX.Element {
  return (
    <footer className="status-bar" data-settings="logos">
      <LogoCredit />
    </footer>
  )
}

export default StatusBar
