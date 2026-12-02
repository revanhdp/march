interface IconProps {
  className?: string
}

export function SparkIcon({ className }: IconProps): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}>
      <path d="M12 2l1.9 5.6a3 3 0 0 0 1.9 1.9L21.4 11.4a.7.7 0 0 1 0 1.3l-5.6 1.9a3 3 0 0 0-1.9 1.9L12 22l-1.9-5.5a3 3 0 0 0-1.9-1.9L2.6 12.7a.7.7 0 0 1 0-1.3l5.6-1.9a3 3 0 0 0 1.9-1.9L12 2z" />
    </svg>
  )
}

export function SpinnerIcon({ className }: IconProps): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden className={className}>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.2" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

export function WarningIcon({ className }: IconProps): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}>
      <path d="M12 2.5a1.6 1.6 0 0 1 1.4.8l9 15.6A1.6 1.6 0 0 1 21 21.3H3a1.6 1.6 0 0 1-1.4-2.4l9-15.6A1.6 1.6 0 0 1 12 2.5zm0 6.2a1 1 0 0 0-1 1v4.6a1 1 0 0 0 2 0V9.7a1 1 0 0 0-1-1zm0 8.3a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4z" />
    </svg>
  )
}

export function MicIcon({ className }: IconProps): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}>
      <path d="M12 14.5a3.5 3.5 0 0 0 3.5-3.5V6a3.5 3.5 0 1 0-7 0v5a3.5 3.5 0 0 0 3.5 3.5z" />
      <path d="M5.5 11a1 1 0 1 1 2 0 4.5 4.5 0 0 0 9 0 1 1 0 1 1 2 0 6.5 6.5 0 0 1-5.5 6.42V20h2a1 1 0 1 1 0 2h-6a1 1 0 1 1 0-2h2v-2.58A6.5 6.5 0 0 1 5.5 11z" />
    </svg>
  )
}

export function StopIcon({ className }: IconProps): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}>
      <rect x="6" y="6" width="12" height="12" rx="2.5" />
    </svg>
  )
}

export function GearIcon({ className }: IconProps): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}>
      <path d="M10.3 2.6a1.5 1.5 0 0 1 3.4 0l.2 1.3c.5.2 1 .5 1.4.8l1.2-.5a1.5 1.5 0 0 1 1.9.7l.9 1.5a1.5 1.5 0 0 1-.4 2l-1 .8a7 7 0 0 1 0 1.6l1 .8a1.5 1.5 0 0 1 .4 2l-.9 1.5a1.5 1.5 0 0 1-1.9.7l-1.2-.5c-.4.3-.9.6-1.4.8l-.2 1.3a1.5 1.5 0 0 1-3.4 0l-.2-1.3c-.5-.2-1-.5-1.4-.8l-1.2.5a1.5 1.5 0 0 1-1.9-.7l-.9-1.5a1.5 1.5 0 0 1 .4-2l1-.8a7 7 0 0 1 0-1.6l-1-.8a1.5 1.5 0 0 1-.4-2l.9-1.5a1.5 1.5 0 0 1 1.9-.7l1.2.5c.4-.3.9-.6 1.4-.8l.2-1.3zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" />
    </svg>
  )
}
