// Numbered steps of a setup done in several places (PC, account, phone)
function Steps({ items }: { items: React.ReactNode[] }): React.JSX.Element {
  return (
    <ol className="steps">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ol>
  )
}

export default Steps
