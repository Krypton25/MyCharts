// Bar replay: an arrow turning back over a clock face, in the line style of the other icons of the app
function ReplayIcon(): React.JSX.Element {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M3 5v5h5" />
      <path d="M3.5 10a9 9 0 1 1 1.2 7" />
      <path d="M12 8v4.5l3 1.8" />
    </svg>
  )
}

export default ReplayIcon
