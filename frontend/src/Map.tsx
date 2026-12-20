import { useState } from "react";
import { current, type State, type Point, type Donation } from "./model";
export function MapView({
  s,
  d,
  select,
  demo,
}: {
  s: State;
  d?: Donation;
  select: (id: string) => void;
  demo: boolean;
}) {
  const [zoom, setZoom] = useState(1);
  const points = [...s.donations, ...s.volunteers, ...s.ngos];
  const a = d && current(s, d.id);
  const v = s.volunteers.find((x) => x.id === a?.volunteerId),
    n = s.ngos.find((x) => x.id === a?.ngoId);
  const bounds = (key: "latitude" | "longitude") => {
    const vals = points.map((x) => x[key]);
    return [Math.min(...vals), Math.max(...vals)];
  };
  const [south, north] = bounds("latitude"),
    [west, east] = bounds("longitude");
  const lat = demo ? 19.061 : (south + north) / 2,
    lon = demo ? 72.85 : (west + east) / 2;
  const scale = demo
    ? 7100
    : Math.min(
        620 / Math.max(0.01, east - west),
        295 / Math.max(0.01, north - south),
      );
  const x = (p: Point) => 375 + (p.longitude - lon) * scale * 0.95,
    y = (p: Point) => 190 - (p.latitude - lat) * scale;
  const center = (p: Point) => x(p) + "," + y(p);
  const cx = d ? x(d) : 375,
    cy = d ? y(d) : 190;
  return (
    <div className="map">
      <svg
        viewBox="0 0 750 380"
        width="100%"
        aria-label="Relative positions of pickups, volunteers and NGOs"
      >
        <defs>
          <pattern
            id="streets"
            width="86"
            height="66"
            patternTransform="rotate(-22)"
            patternUnits="userSpaceOnUse"
          >
            <rect width="86" height="66" fill="#e6ebe6" />
            <path
              d="M0 0H86V66H0Z M31 0V66 M0 39H86 M58 0V39"
              fill="none"
              stroke="#fafbf8"
              strokeWidth="3"
            />
          </pattern>
        </defs>
        <g
          transform={`translate(${(1 - zoom) * cx} ${(1 - zoom) * cy}) scale(${zoom})`}
        >
          <rect
            width="750"
            height="380"
            fill={demo ? "url(#streets)" : "#e6eee9"}
          />
          {demo && (
            <>
              <path
                fill="#cde1c8"
                d="M218 5l85 3 14 36-62 27zM590 210l66-21 28 50-80 27zM236 280l52-22 19 34-49 22z"
              />
              <path
                d="M0 0H146L172 55 136 125 153 190 119 244 168 311 286 345 320 380H0ZM750 132Q520 165 460 275T303 380H356Q470 315 495 261T750 153"
                fill="#badfe7"
              />
              {[
                "M137 248 Q316 220 347 153T623 72 L750 40",
                "M175 0L251 209 387 337 457 380",
                "M338 0L384 104 531 206 610 380",
                "M105 317L302 261 500 226 750 231",
                "M485 0L460 150 397 380",
              ].map((path) => (
                <g key={path}>
                  <path
                    d={path}
                    stroke="#d6dcd4"
                    strokeWidth="10"
                    fill="none"
                  />
                  <path d={path} stroke="white" strokeWidth="7" fill="none" />
                </g>
              ))}
              <g
                fill="#72837c"
                fontSize="12"
                letterSpacing="2"
                fontWeight="700"
              >
                <text x="176" y="170">
                  BANDRA
                </text>
                <text x="523" y="115">
                  BKC
                </text>
                <text x="435" y="365">
                  DHARAVI
                </text>
                <text x="345" y="80">
                  KHAR
                </text>
              </g>
            </>
          )}
          {v &&
            d &&
            n &&
            !["REJECTED", "CANCELLED", "DELIVERED", "TIMED_OUT"].includes(
              a!.status,
            ) && (
              <polyline
                points={[v, d, n].map(center).join(" ")}
                fill="none"
                stroke="#00775a"
                strokeWidth="4"
                strokeDasharray="9 6"
                className="route"
              />
            )}
          {s.ngos.map((p) => (
            <rect
              key={p.id}
              x={x(p) - 8}
              y={y(p) - 8}
              width="16"
              height="16"
              rx="4"
              fill="#7756b4"
              stroke="white"
              strokeWidth="3"
            >
              <title>{p.name}</title>
            </rect>
          ))}
          {s.volunteers.map((p) => (
            <circle
              key={p.id}
              cx={x(p)}
              cy={y(p)}
              r="7"
              stroke="white"
              strokeWidth="3"
              fill="#197d68"
            >
              <title>{p.name}</title>
            </circle>
          ))}
          {s.donations.map((p) => (
            <g
              key={p.id}
              onClick={() => select(p.id)}
              style={{ cursor: "pointer" }}
              transform={"translate(" + center(p) + ")"}
            >
              <title>{p.donorName}</title>
              {p === d && <circle r="25" fill="#f4772650" />}
              <circle
                r={p === d ? 13 : 8}
                fill="#ef702d"
                stroke="white"
                strokeWidth="3"
              />
            </g>
          ))}
        </g>
      </svg>
      <div className="zoom">
        <button
          aria-label="Zoom in"
          onClick={() => setZoom(Math.min(3, zoom + 0.5))}
        >
          +
        </button>
        <button
          aria-label="Zoom out"
          onClick={() => setZoom(Math.max(1, zoom - 0.5))}
        >
          −
        </button>
      </div>
      <small className="caption">
        {demo ? "Mumbai · schematic" : "Coordinate plot"} · Straight lines only
      </small>
    </div>
  );
}
