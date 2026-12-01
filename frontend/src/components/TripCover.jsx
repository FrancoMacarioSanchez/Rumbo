export function RouteDeco({ width = 180 }) {
  return (
    <svg className="route-deco" width={width} viewBox="0 0 180 90" aria-hidden="true">
      <path d="M6 80 C 50 30, 90 90, 130 40 S 170 10, 176 8" fill="none" stroke="#fff" strokeWidth="3" strokeDasharray="2 9" strokeLinecap="round" />
      <circle cx="6" cy="80" r="5" fill="#fff" />
      <path d="M176 8 l-12 -3 l2 5 l-2 5 z" fill="#fff" />
    </svg>
  )
}
