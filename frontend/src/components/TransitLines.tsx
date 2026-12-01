// Decorative background: two bus-line style tracks (90° turns) across the whole window, fixed
// behind everything. Coordinates are percentages of the window, so the tracks stretch to any
// size and their horizontal and vertical segments stay straight. Purely decorative: hidden from
// assistive tech, and opaque surfaces (header, cards, footer) sit on top of it.

// % of the window, or a fixed length such as '80px' where a spot must not depend on the height.
type Point = [x: number, y: number | string]
const len = (v: number | string) => (typeof v === 'number' ? `${v}%` : v)

// 1. From the top-right corner, down through the middle, and back up to the top-left corner.
// Its top runs at 80px: in the gap between the header and the page title on desktop, behind the
// (taller) header on mobile. A % would cross the title on some screen heights.
const TOP = '80px'
const arch: Point[] = [
  [100, TOP],
  [78, TOP],
  [78, 50],
  [24, 50],
  [24, TOP],
  [0, TOP],
]

// 2. From the bottom-left corner across to the right edge, where it fades out.
const crossing: Point[] = [
  [0, 90],
  [30, 90],
  [30, 74],
  [62, 74],
  [62, 84],
  [100, 84],
]

// Stations: soft orange dots, only on the left half.
const stations: Point[] = [
  [24, TOP],
  [24, 31],
  [24, 50],
  [40, 50],
  [12, 90],
  [30, 82],
  [30, 74],
  [46, 74],
]

function Track({ points, stroke }: Readonly<{ points: Point[]; stroke?: string }>) {
  return points.slice(1).map(([x2, y2], i) => {
    const [x1, y1] = points[i]
    return <line key={i} x1={len(x1)} y1={len(y1)} x2={len(x2)} y2={len(y2)} stroke={stroke} />
  })
}

export function TransitLines() {
  return (
    <div className="transit-lines" aria-hidden="true">
      <svg className="transit-lines__svg" focusable="false">
        <defs>
          {/* In window coordinates: a gradient in the line's own box fails on straight lines. */}
          <linearGradient id="transit-fade" gradientUnits="userSpaceOnUse" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" style={{ stopColor: 'var(--accent)', stopOpacity: 1 }} />
            <stop offset="65%" style={{ stopColor: 'var(--accent)', stopOpacity: 0.8 }} />
            <stop offset="100%" style={{ stopColor: 'var(--accent)', stopOpacity: 0 }} />
          </linearGradient>
        </defs>
        <Track points={arch} />
        <Track points={crossing} stroke="url(#transit-fade)" />
        {stations.map(([x, y], i) => (
          <circle key={i} className="transit-lines__station" cx={len(x)} cy={len(y)} r={i % 3 === 0 ? 6 : 4} />
        ))}
      </svg>
    </div>
  )
}
