"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { ExternalLink, LocateFixed, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { parseLocationInput } from "@/lib/geo/parse-location";

type Props = {
  defaultLatitude?: number | null;
  defaultLongitude?: number | null;
  defaultRadius?: number | null;
};

// Accuracy worse than this (meters) is shown as a warning: the owner should
// move outdoors or near a window and try again before saving.
const WEAK_ACCURACY_METERS = 50;

/**
 * Branch location inputs. The owner can stand inside the branch and press
 * "Use my current location", or paste a Google Maps link, instead of typing
 * latitude and longitude by hand. Field names stay latitude / longitude /
 * geofenceRadius so the existing server actions read them unchanged.
 */
export function LocationFields({ defaultLatitude, defaultLongitude, defaultRadius }: Props) {
  const t = useTranslations("branches");
  const [latitude, setLatitude] = useState(defaultLatitude != null ? String(defaultLatitude) : "");
  const [longitude, setLongitude] = useState(defaultLongitude != null ? String(defaultLongitude) : "");
  const [mapsLink, setMapsLink] = useState("");
  const [locating, setLocating] = useState(false);
  const [message, setMessage] = useState<{ tone: "info" | "warn" | "error"; text: string } | null>(null);

  const hasCoordinates = latitude.trim() !== "" && longitude.trim() !== "";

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
        setLatitude(position.coords.latitude.toFixed(6));
        setLongitude(position.coords.longitude.toFixed(6));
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
    if (!value.trim()) return;
    const parsed = parseLocationInput(value);
    if (parsed.ok) {
      setLatitude(String(parsed.latitude));
      setLongitude(String(parsed.longitude));
      setMessage({ tone: "info", text: t("mapsLinkRead") });
    } else if (parsed.reason === "short_link") {
      setMessage({ tone: "warn", text: t("mapsLinkShort") });
    } else {
      setMessage({ tone: "error", text: t("mapsLinkInvalid") });
    }
  }

  const toneClass =
    message?.tone === "error" ? "text-destructive" : message?.tone === "warn" ? "text-amber-700" : "text-muted-foreground";

  return (
    <div className="grid gap-3 sm:col-span-3 sm:grid-cols-3">
      <div className="flex flex-wrap items-end gap-2 sm:col-span-3">
        <Button type="button" variant="outline" size="sm" onClick={useCurrentLocation} disabled={locating}>
          {locating ? <Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" /> : <LocateFixed className="me-1.5 h-3.5 w-3.5" />}
          {locating ? t("locating") : t("useMyLocation")}
        </Button>
        <div className="min-w-[14rem] flex-1">
          <Label htmlFor="mapsLink">{t("mapsLinkLabel")}</Label>
          <Input
            id="mapsLink"
            value={mapsLink}
            onChange={(e) => applyMapsLink(e.target.value)}
            placeholder="https://www.google.com/maps/..."
            dir="ltr"
            autoComplete="off"
          />
        </div>
        {hasCoordinates && (
          <a
            href={`https://www.google.com/maps?q=${encodeURIComponent(`${latitude},${longitude}`)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 pb-2 text-xs text-primary underline-offset-2 hover:underline"
          >
            <ExternalLink className="h-3.5 w-3.5" /> {t("viewOnMap")}
          </a>
        )}
      </div>
      {message && <p className={`text-xs sm:col-span-3 ${toneClass}`}>{message.text}</p>}
      <div>
        <Label htmlFor="latitude">{t("latitudeLabel")}</Label>
        <Input id="latitude" name="latitude" type="number" step="any" min={-90} max={90} value={latitude} onChange={(e) => setLatitude(e.target.value)} placeholder="30.0254" dir="ltr" />
      </div>
      <div>
        <Label htmlFor="longitude">{t("longitudeLabel")}</Label>
        <Input id="longitude" name="longitude" type="number" step="any" min={-180} max={180} value={longitude} onChange={(e) => setLongitude(e.target.value)} placeholder="31.4913" dir="ltr" />
      </div>
      <div>
        <Label htmlFor="geofenceRadius">{t("geofenceRadiusLabel")}</Label>
        <Input id="geofenceRadius" name="geofenceRadius" type="number" min={50} max={2000} defaultValue={defaultRadius ?? 150} />
        <p className="mt-1 text-xs text-muted-foreground">{t("geofenceRadiusHint")}</p>
      </div>
    </div>
  );
}
