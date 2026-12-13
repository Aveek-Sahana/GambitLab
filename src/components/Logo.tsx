/** Gambit Lab mark: a knight bubbling up inside an Erlenmeyer flask. */
export function Logo({ size = 44 }: { size?: number }) {
  return (
    <svg className="logo-mark" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <circle className="logo-mark__bubble" cx="31" cy="11" r="2.2" />
      <circle className="logo-mark__bubble logo-mark__bubble--2" cx="35.5" cy="5.5" r="1.5" />
      <path
        className="logo-mark__liquid"
        d="M14.2 27h19.6l6 10.6A3.6 3.6 0 0 1 36.7 43H11.3a3.6 3.6 0 0 1-3.1-5.4z"
      />
      <path
        className="logo-mark__glass"
        d="M17 5h14M20 5v12.5L7.4 37.6A4 4 0 0 0 10.8 44h26.4a4 4 0 0 0 3.4-6.4L28 17.5V5"
        fill="none"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="logo-mark__knight"
        d="M18.5 41.5h12.5c.2-3.6-1.8-5.6-2.3-8.6 1.6.9 3.6.6 4.1-1.1l-3.4-5.4c-.8-1.2-2.4-2-4.1-2.1l-.9-1.9-1 2c-3 1.1-5 4.3-4.9 8l2.7.4c.9 2.1-.2 4.6-2.7 6.4z"
      />
    </svg>
  )
}
