"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { ExternalLink, LocateFixed, Loader2, Link2, MapPin, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isValidLatLng, parseLocationInput } from "@/lib/geo/parse-location";
import { resolveMapsLinkAction } from "@/app/(tenant)/branches/location-actions";
import { BranchMapPreview } from "./BranchMapPreview";

type Props = {
  defaultLatitude?: number | null;
  defaultLongitude?: number | null;
  defaultRadius?: number | null;
};

// Accuracy worse than this (meters) is shown as a warning: the owner should
// move outdoors or near a window and try again before saving.
const WEAK_ACCURACY_METERS = 50;
export const DEFAULT_BRANCH_RADIUS = 250;
const MIN_RADIUS = 50;
const MAX_RADIUS = 2000;
const SLIDER_MAX = 1000;

/**
 * Branch location inputs. The owner pastes the branch's Google Maps link
 * (full or short share link), or stands inside the branch and presses
 * "Use my current location". Coordinates can still be typed by hand under
 * "Enter coordinates manually". A map shows the pin and the clock-in circle.
 * Field names stay latitude / longitude / geofenceRadius so the existing
 * server actions read them unchanged.
 */
export function LocationFields({ defaultLatitude, defaultLongitude, defaultRadius }: Props) {
  const t = useTranslations("branches");
  const [latitude, setLatitude] = useState(defaultLatitude != null ? String(defaultLatitude) : "");
  const [longitude, setLongitude] = useState(defaultLongitude != null ? String(defaultLongitude) : "");
  const [radius, setRadius] = useState(String(defaultRadius ?? DEFAULT_BRANCH_RADIUS));
  const [mapsLink, setMapsLink] = useState("");
  const [locating, setLocating] = useState(false);
  const [resolving, startResolving] = useTransition();
  const [message, setMessage] = useState<{ tone: "info" | "warn" | "error"; text: string } | null>(null);

  const lat = Number(latitude);
  const lng = Number(longitude);
  const hasCoordinates = latitude.trim() !== "" && longitude.trim() !== "" && isValidLatLng(lat, lng);
  const radiusNumber = Math.min(MAX_RADIUS, Math.max(MIN_RADIUS, Number(radius) || DEFAULT_BRANCH_RADIUS));

  function setPoint(nextLat: number, nextLng: number) {
    setLatitude(nextLat.toFixed(6));
    setLongitude(nextLng.toFixed(6));
  }

  function useCurrentLocation() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setMessage({ tone: "error", text: t("geolocationUnsupported") });
      return;
    }
    setLocating(true);
    setMessage(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        setPoint(position.coords.latitude, position.coords.longitude);
        const accuracy = Math.round(position.coords.accuracy);
        setMessage(
          accuracy > WEAK_ACCURACY_METERS
            ? { tone: "warn", text: t("locationAccuracyWeak", { meters: accuracy }) }
            : { tone: "info", text: t("locationAccuracy", { meters: accuracy }) },
        );
      },
      (error) => {
        setLocating(false);
        setMessage({
          tone: "error",
          text: error.code === error.PERMISSION_DENIED ? t("geolocationDenied") : t("geolocationFailed"),
        });
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }

  function applyMapsLink(value: string) {
    setMapsLink(value);
    if (!value.trim()) {
      setMessage(null);
      return;
    }
    const parsed = parseLocationInput(value);
    if (parsed.ok) {
      setPoint(parsed.latitude, parsed.longitude);
      setMessage({ tone: "info", text: t("mapsLinkRead") });
      return;
    }
    if (parsed.reason !== "short_link") {
      setMessage({ tone: "error", text: t("mapsLinkInvalid") });
      return;
    }
    setMessage({ tone: "info", text: t("mapsLinkResolving") });
    startResolving(async () => {
      const resolved = await resolveMapsLinkAction(value.trim());
      if (resolved.ok) {
        setPoint(resolved.latitude, resolved.longitude);
        setMessage({ tone: "info", text: t("mapsLinkRead") });
      } else {
        setMessage({ tone: "warn", text: t("mapsLinkShortFailed") });
      }
    });
  }

  const toneClass =
    message?.tone === "error"
      ? "border-destructive/30 bg-destructive/5 text-destructive"
      : message?.tone === "warn"
        ? "border-amber-300/70 bg-amber-50 text-amber-800"
        : "border-[#1e88e5]/25 bg-[#1e88e5]/5 text-[#0b4f94]";

  return (
    <fieldset className="col-span-full grid gap-4 rounded-2xl border border-border/80 bg-muted/30 p-4 sm:p-5">
      <legend className="flex items-center gap-2 px-1 text-base font-bold text-foreground">
        <MapPin className="h-5 w-5 text-[#1e88e5]" />
        {t("locationTitle")}
      </legend>
      <p className="-mt-1 text-sm leading-relaxed text-muted-foreground">{t("locationHelpLink")}</p>

      <div className="grid gap-2">
        <Label htmlFor="mapsLink">{t("mapsLinkLabelPrimary")}</Label>
        <div className="relative">
          <Link2 className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="mapsLink"
            value={mapsLink}
            onChange={(e) => applyMapsLink(e.target.value)}
            placeholder="https://maps.app.goo.gl/…"
            dir="ltr"
            inputMode="url"
            autoComplete="off"
            className="ps-10"
          />
          {resolving ? (
            <Loader2 className="absolute end-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
          ) : null}
        </div>
      </div>

      <div className="flex items-center gap-3 text-sm text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        {t("orDivider")}
        <span className="h-px flex-1 bg-border" />
      </div>

      <Button type="button" variant="outline" onClick={useCurrentLocation} disabled={locating} className="w-full sm:w-auto sm:justify-self-start">
        {locating ? <Loader2 className="h-4 w-4 animate-spin" /> : <LocateFixed className="h-4 w-4" />}
        {locating ? t("locating") : t("useMyLocationInBranch")}
      </Button>

      {message ? <p className={`rounded-xl border px-3.5 py-2.5 text-sm leading-relaxed ${toneClass}`}>{message.text}</p> : null}

      <div className="grid gap-2">
        <div className="flex items-baseline justify-between gap-2">
          <Label htmlFor="geofenceRadius">{t("clockInRadiusLabel")}</Label>
          <span className="text-base font-bold text-foreground" dir="ltr">{radiusNumber} m</span>
        </div>
        <input
          type="range"
          aria-label={t("clockInRadiusLabel")}
          min={MIN_RADIUS}
          max={SLIDER_MAX}
          step={10}
          value={Math.min(radiusNumber, SLIDER_MAX)}
          onChange={(e) => setRadius(e.target.value)}
          className="h-2 w-full cursor-pointer accent-[#1e88e5]"
        />
        <div className="flex items-center gap-2">
          <Input
            id="geofenceRadius"
            name="geofenceRadius"
            type="number"
            min={MIN_RADIUS}
            max={MAX_RADIUS}
            value={radius}
            onChange={(e) => setRadius(e.target.value)}
            onBlur={() => setRadius(String(radiusNumber))}
            className="w-28"
            dir="ltr"
          />
          <span className="text-sm text-muted-foreground">{t("metersUnit")}</span>
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground">{t("clockInRadiusHint", { radius: radiusNumber, diameter: radiusNumber * 2 })}</p>
      </div>

      {hasCoordinates ? (
        <div className="grid gap-2">
          <BranchMapPreview latitude={lat} longitude={lng} radius={radiusNumber} />
          <a
            href={`https://www.google.com/maps?q=${encodeURIComponent(`${latitude},${longitude}`)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 justify-self-start text-sm font-semibold text-[#0b5cab] underline-offset-2 hover:underline"
          >
            <ExternalLink className="h-4 w-4" /> {t("viewOnGoogleMaps")}
          </a>
        </div>
      ) : (
        <div className="flex items-center gap-3 rounded-xl border border-dashed border-border bg-card px-4 py-5 text-sm text-muted-foreground">
          <MapPin className="h-5 w-5 shrink-0" />
          {t("noLocationYet")}
        </div>
      )}

      <details className="group rounded-xl border border-border/70 bg-card" open={!hasCoordinates && (defaultLatitude != null)}>
        <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-semibold text-foreground">
          {t("manualCoordinates")}
          <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" />
        </summary>
        <div className="grid gap-3 px-4 pb-4 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="latitude">{t("latitudeLabel")}</Label>
            <Input id="latitude" name="latitude" type="number" step="any" min={-90} max={90} value={latitude} onChange={(e) => setLatitude(e.target.value)} placeholder="30.0254" dir="ltr" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="longitude">{t("longitudeLabel")}</Label>
            <Input id="longitude" name="longitude" type="number" step="any" min={-180} max={180} value={longitude} onChange={(e) => setLongitude(e.target.value)} placeholder="31.4913" dir="ltr" />
          </div>
        </div>
      </details>
    </fieldset>
  );
}
