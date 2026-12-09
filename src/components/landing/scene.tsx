import { memo } from "react";

import { FRAME } from "@/components/ui";

const HORIZON = 262;
type Take = 0 | 1 | 2;
const TAKES = [
  { mx: 640, my: 120, bx: 300, s: 1 },
  { mx: 570, my: 150, bx: 400, s: 1.35 },
  { mx: 200, my: 110, bx: 560, s: 0.75 },
] as const;
const BIRDS: [number, number, number][] = [
  [-170, -30, 1],
  [-130, -52, 0.8],
  [-205, -62, 0.65],
  [-105, -14, 0.55],
  [-235, -24, 0.5],
];
const CRATERS: [number, number, number][] = [
  [-0.3, -0.2, 0.17],
  [0.28, 0.12, 0.24],
  [-0.08, 0.46, 0.1],
];
const n = (value: number) => Number(value.toFixed(2));
const range = (length: number) => Array.from({ length }, (_, i) => i);

function ridge(take: number, y: number, a: number, f: number) {
  const points = range(81).map((i) => {
    const x = i * 10;
    const lift = Math.abs(Math.sin(x * f + take * 2)) * a + Math.abs(Math.sin(x * f * 2.7)) * a * 0.35;
    return `L${x} ${n(y - lift)}`;
  });
  return `M0 ${HORIZON}${points.join("")}L800 ${HORIZON}Z`;
}

function swell(take: number, i: number) {
  const y = HORIZON + 5 + i * i * 0.46 + i * 2;
  return range(101)
    .map((k) => {
      const x = k * 8;
      return `${k ? "L" : "M"}${x} ${n(y + Math.sin(x * (0.05 - i * 0.0015) + i * 1.7 + take) * (1 + i * 0.22))}`;
    })
    .join("");
}

interface SceneProps {
  take: Take;
  edit?: number;
  view?: string;
}

export const Scene = memo(({ take, edit = 0, view = "0 0 800 450" }: SceneProps) => {
  const v = TAKES[take];
  const r = 46 + 38 * edit;
  return (
    <svg viewBox={view} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="800" height="450" fill="#060606" />
      {range(90).map((i) => (
        <circle
          key={i}
          cx={n((i * 137.5) % 800)}
          cy={n((i * 71.3) % 235)}
          r={i % 7 ? 0.8 : 1.7}
          fill="#fff"
          opacity={n(0.25 + (i % 5) * 0.13)}
        />
      ))}
      {range(6).map((i) => (
        <circle
          key={i}
          cx={v.mx}
          cy={v.my}
          r={n(r + (i + 1) * 11)}
          fill="none"
          stroke="#fff"
          opacity={n(0.172 - i * 0.028)}
        />
      ))}
      <circle cx={v.mx} cy={v.my} r={n(r)} fill="#f4f4f4" />
      {CRATERS.map(([dx, dy, size]) => (
        <circle key={dx} cx={n(v.mx + dx * r)} cy={n(v.my + dy * r)} r={n(size * r)} fill="#d4d4d4" />
      ))}
      <path d={ridge(take, HORIZON - 6, 62, 0.0085)} fill="#101010" stroke="#fff" strokeOpacity="0.35" />
      <path d={ridge(take, HORIZON, 28, 0.016)} fill="#0a0a0a" stroke="#fff" strokeOpacity="0.55" />
      <rect y={HORIZON} width="800" height={450 - HORIZON} fill="#050505" />
      {range(20).map((i) => (
        <path
          key={i}
          d={swell(take, i)}
          fill="none"
          stroke="#fff"
          strokeWidth={n(0.6 + i * 0.04)}
          opacity={n(0.12 + i * 0.012)}
          strokeDasharray={`${30 + i * 6} ${8 + (i % 4) * 9}`}
        />
      ))}
      {range(16).map((i) => {
        const w = r * 1.5 * (1 - i / 22) * (0.5 + ((i * 37) % 10) / 14);
        return (
          <rect
            key={i}
            x={n(v.mx - w / 2 + (i % 2 ? 7 : -7))}
            y={HORIZON + 6 + i * 10}
            width={n(w)}
            height="2"
            rx="1"
            fill="#fff"
            opacity={n(0.7 - i * 0.035)}
          />
        );
      })}
      <g transform={`translate(${v.bx} ${HORIZON + 46}) scale(${v.s})`}>
        <path d="M-62 0H66L46 22H-44Z" fill="#fff" />
        <path d="M0 -4V-112" stroke="#fff" strokeWidth="2.5" />
        <path d="M5 -108C44 -80 58 -40 56 -10H5Z" fill="#fff" />
        <path d="M-5 -92C-24 -66 -40 -38 -48 -10H-5Z" fill="#bdbdbd" />
        <path d="M0 -112l18 5-18 6z" fill="#fff" />
        <path d="M-50 30H54M-30 38H34M-14 46H18" stroke="#fff" opacity="0.4" strokeWidth="2" />
      </g>
      {BIRDS.map(([dx, dy, s], i) => (
        <path
          key={dx}
          transform={`translate(${v.mx + dx} ${n(v.my + dy + (1 - edit) * 18)}) scale(${s})`}
          d="M-16 0Q-8 -10 0 0Q8 -10 16 0"
          fill="none"
          stroke="#fff"
          strokeWidth="2.5"
          strokeLinecap="round"
          opacity={n(Math.max(0, edit * 1.6 - i * 0.12))}
        />
      ))}
    </svg>
  );
});

export function Still({ take }: { take: Take }) {
  return (
    <span className={`${FRAME} max-w-80 [&>svg]:size-full`}>
      <Scene take={take} />
    </span>
  );
}
