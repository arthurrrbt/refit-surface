"use client";

import { useState } from "react";

type Point = { key: string; appointments: number; signed: number };

const W = 640;
const H = 190;
const PAD = { l: 28, r: 8, t: 12, b: 24 };

const label = (key: string, byMonth: boolean, long = false) => {
  const [y, m, d] = key.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d || 1, 12));
  return byMonth
    ? new Intl.DateTimeFormat("fr-FR", { month: long ? "long" : "short", year: long ? "numeric" : undefined, timeZone: "UTC" }).format(date)
    : new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: long ? "long" : "numeric", weekday: long ? "long" : undefined, timeZone: "UTC" }).format(date);
};

/** Courbe d'activité : rendez-vous pris (bleu) et devis signés (gris pointillé), avec repère et infobulle au survol. */
export function ActivityChart({ points, byMonth }: { points: Point[]; byMonth: boolean }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...points.flatMap((p) => [p.appointments, p.signed]));
  const top = Math.max(2, Math.ceil(max / 2) * 2); // graduation paire, au moins 2
  const x = (i: number) => PAD.l + (points.length < 2 ? 0 : (i / (points.length - 1)) * (W - PAD.l - PAD.r));
  const y = (v: number) => PAD.t + (1 - v / top) * (H - PAD.t - PAD.b);
  const path = (k: "appointments" | "signed") => points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p[k]).toFixed(1)}`).join(" ");
  const area = `${path("appointments")} L${x(points.length - 1)} ${y(0)} L${x(0)} ${y(0)} Z`;
  const ticks = [0, top / 2, top];
  const every = Math.ceil(points.length / 6); // 6 étiquettes au plus sur l'axe

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    const i = Math.round(((px - PAD.l) / (W - PAD.l - PAD.r)) * (points.length - 1));
    setHover(Math.min(points.length - 1, Math.max(0, i)));
  }

  const h = hover === null ? null : points[hover];
  return (
    <div className="relative mt-3">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full touch-none" onPointerMove={onMove} onPointerLeave={() => setHover(null)} role="img" aria-label="Évolution des rendez-vous pris et des devis signés">
        <defs>
          <linearGradient id="refit-area" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#00b4ef" stopOpacity="0.16" />
            <stop offset="1" stopColor="#00b4ef" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="#000" strokeOpacity="0.06" />
            <text x={0} y={y(t) + 3} fontSize="10" fill="#000" fillOpacity="0.4">
              {t}
            </text>
          </g>
        ))}
        <path d={area} fill="url(#refit-area)" />
        <path d={path("signed")} fill="none" stroke="#a9acaf" strokeWidth="2" strokeDasharray="4 4" />
        <path d={path("appointments")} fill="none" stroke="#00b4ef" strokeWidth="2" />
        {points.map((p, i) =>
          i % every === 0 || i === points.length - 1 ? (
            <text key={p.key} x={x(i)} y={H - 6} fontSize="10" fill="#000" fillOpacity="0.4" textAnchor={i === 0 ? "start" : i === points.length - 1 ? "end" : "middle"}>
              {label(p.key, byMonth)}
            </text>
          ) : null,
        )}
        {h && hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={y(0)} stroke="#0d0e0f" strokeDasharray="3 3" strokeOpacity="0.6" />
            <circle cx={x(hover)} cy={y(h.signed)} r="4" fill="#fff" stroke="#a9acaf" strokeWidth="2" />
            <circle cx={x(hover)} cy={y(h.appointments)} r="4" fill="#fff" stroke="#00b4ef" strokeWidth="2" />
          </g>
        )}
      </svg>
      {h && hover !== null && (
        <div
          className="pointer-events-none absolute top-1 rounded-lg border border-black/[0.08] bg-paper px-3 py-2 text-xs shadow-sm"
          style={{ left: `${(x(hover) / W) * 100}%`, transform: hover > points.length / 2 ? "translateX(calc(-100% - 10px))" : "translateX(10px)" }}
        >
          <p className="text-ink/50 first-letter:uppercase">{label(h.key, byMonth, true)}</p>
          <p className="mt-1">
            <span className="mr-1.5 inline-block size-2 rounded-full bg-accent" />
            {h.appointments} rendez-vous
          </p>
          <p>
            <span className="mr-1.5 inline-block size-2 rounded-full bg-[#a9acaf]" />
            {h.signed} devis signé{h.signed > 1 ? "s" : ""}
          </p>
        </div>
      )}
    </div>
  );
}
