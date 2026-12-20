"use client";

/**
 * Small map of the branch pin with the clock-in circle drawn to scale.
 * Uses OpenStreetMap tiles in a plain SVG (no map library, no iframe).
 */
import { useTranslations } from "next-intl";

const VIEW_W = 600;
const VIEW_H = 320;
const TILE = 256;

function worldPixel(lat: number, lng: number, zoom: number) {
  const size = TILE * 2 ** zoom;
  const sin = Math.sin((lat * Math.PI) / 180);
  const x = ((lng + 180) / 360) * size;
  const y = (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size;
  return { x, y };
}

function metersPerPixel(lat: number, zoom: number) {
  return (156543.03392 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom;
}

/** Largest zoom whose circle still fits in about two thirds of the height. */
function pickZoom(lat: number, radius: number) {
  for (let zoom = 18; zoom >= 3; zoom--) {
    if ((2 * radius) / metersPerPixel(lat, zoom) <= VIEW_H * 0.68) return zoom;
  }
  return 3;
}

export function BranchMapPreview({ latitude, longitude, radius }: { latitude: number; longitude: number; radius: number }) {
  const t = useTranslations("branches");
  const zoom = pickZoom(latitude, radius);
  const center = worldPixel(latitude, longitude, zoom);
  const left = center.x - VIEW_W / 2;
  const top = center.y - VIEW_H / 2;
  const tiles: { key: string; href: string; x: number; y: number }[] = [];
  const max = 2 ** zoom;
  for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + VIEW_W) / TILE); tx++) {
    for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + VIEW_H) / TILE); ty++) {
      if (ty < 0 || ty >= max) continue;
      const wrapped = ((tx % max) + max) % max;
      tiles.push({
        key: `${tx}:${ty}`,
        href: `https://tile.openstreetmap.org/${zoom}/${wrapped}/${ty}.png`,
        x: tx * TILE - left,
        y: ty * TILE - top,
      });
    }
  }
  const r = radius / metersPerPixel(latitude, zoom);
  const cx = VIEW_W / 2;
  const cy = VIEW_H / 2;

  return (
    <figure className="overflow-hidden rounded-2xl border border-border/80 bg-muted shadow-[var(--shadow-card)]">
      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        className="block h-auto w-full"
        role="img"
        aria-label={t("mapPreviewLabel", { radius })}
      >
        {tiles.map((tile) => (
          <image key={tile.key} href={tile.href} x={tile.x} y={tile.y} width={TILE} height={TILE} />
        ))}
        <circle cx={cx} cy={cy} r={r} fill="rgba(30,136,229,0.18)" stroke="#1e88e5" strokeWidth={3} />
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="#ffffff" strokeOpacity={0.7} strokeWidth={1} strokeDasharray="6 6" />
        <g transform={`translate(${cx} ${cy})`}>
          <path d="M0 0 C -4 -10 -14 -16 -14 -27 A 14 14 0 1 1 14 -27 C 14 -16 4 -10 0 0 Z" fill="#0b2545" stroke="#ffffff" strokeWidth={2.5} />
          <circle cx={0} cy={-27} r={5} fill="#ffffff" />
        </g>
        <g transform={`translate(${cx + r * 0.7071} ${cy - r * 0.7071})`}>
          <rect x={-34} y={-15} width={68} height={26} rx={13} fill="#0b2545" />
          <text x={0} y={3} textAnchor="middle" fontSize={14} fontWeight={700} fill="#ffffff" direction="ltr">
            {radius} m
          </text>
        </g>
      </svg>
      <figcaption className="flex items-center justify-between gap-2 border-t border-border/70 bg-card px-3 py-2 text-xs text-muted-foreground">
        <span>{t("mapPreviewCaption", { radius })}</span>
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="shrink-0 underline-offset-2 hover:underline" dir="ltr">
          © OpenStreetMap
        </a>
      </figcaption>
    </figure>
  );
}
