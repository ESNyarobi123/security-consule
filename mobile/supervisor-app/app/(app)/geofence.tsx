import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useOnline } from '@/hooks/useOnline';
import { useSiteDuty } from '@/hooks/useSiteDuty';
import type { SupervisorVisitSite } from '@/services/attendance';
import { getInspectionGps, type FieldGps } from '@/services/location';
import { updateSiteGeofence } from '@/services/sites';
import { colors } from '@/ui/theme';
import { Banner, Button, Card, Empty, Field, Section, Screen } from '@/ui/ui';

/** Great-circle distance in metres between two lat/lon points (haversine). */
function distanceMetres(
  aLat: number,
  aLon: number,
  bLat: number,
  bLon: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLon = toRad(bLon - aLon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

/** Radius bounds and pin rules mirror PATCH /enterprise/sites validation. */
const MIN_RADIUS_M = 30;
const MAX_RADIUS_M = 5000;

export default function GeofenceScreen() {
  const online = useOnline();
  const { sites, refresh } = useSiteDuty();
  const [editing, setEditing] = useState<SupervisorVisitSite | null>(null);
  const [latText, setLatText] = useState('');
  const [lonText, setLonText] = useState('');
  const [radiusText, setRadiusText] = useState('');
  const [gps, setGps] = useState<FieldGps | null>(null);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  function openEditor(site: SupervisorVisitSite) {
    setEditing(site);
    setLatText(
      site.latitude == null ? '' : site.latitude.toFixed(6),
    );
    setLonText(
      site.longitude == null ? '' : site.longitude.toFixed(6),
    );
    setRadiusText(String(site.geofenceRadiusM));
    setGps(null);
    setError(null);
    setNotice(null);
  }

  async function onUseGps() {
    setGpsBusy(true);
    setError(null);
    try {
      const fix = await getInspectionGps();
      if (!fix) {
        setError('No GPS fix — check location permission and try again.');
        return;
      }
      setGps(fix);
      setLatText(fix.latitude.toFixed(6));
      setLonText(fix.longitude.toFixed(6));
    } finally {
      setGpsBusy(false);
    }
  }

  /**
   * Client-side mirror of the server's rules: the pin needs BOTH coordinates,
   * latitude -90..90, longitude -180..180, radius a whole 30..5000 metres.
   */
  function validate(): {
    latitude: number;
    longitude: number;
    geofenceRadiusM: number;
  } | null {
    const lat = Number(latText.trim());
    const lon = Number(lonText.trim());
    const radius = Number(radiusText.trim());
    if (!latText.trim() || !lonText.trim()) {
      setError('Provide both latitude and longitude — a pin needs both.');
      return null;
    }
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      setError('Latitude must be a number between -90 and 90.');
      return null;
    }
    if (!Number.isFinite(lon) || lon < -180 || lon > 180) {
      setError('Longitude must be a number between -180 and 180.');
      return null;
    }
    if (
      !Number.isInteger(radius) ||
      radius < MIN_RADIUS_M ||
      radius > MAX_RADIUS_M
    ) {
      setError(
        `Radius must be a whole number between ${MIN_RADIUS_M} and ${MAX_RADIUS_M} metres.`,
      );
      return null;
    }
    return { latitude: lat, longitude: lon, geofenceRadiusM: radius };
  }

  async function onSave() {
    if (!editing || !online) return;
    const body = validate();
    if (!body) return;
    setSaveBusy(true);
    setError(null);
    try {
      await updateSiteGeofence(editing.id, body);
      await refresh();
      setNotice(`${editing.code} geofence saved.`);
      setEditing(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSaveBusy(false);
    }
  }

  // Distance/radius status against the values currently in the form.
  const status = (() => {
    const lat = Number(latText.trim());
    const lon = Number(lonText.trim());
    const radius = Number(radiusText.trim());
    if (!gps || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    const metres = distanceMetres(gps.latitude, gps.longitude, lat, lon);
    const inside = Number.isFinite(radius) && metres <= radius;
    return {
      metres,
      inside,
      text: Number.isFinite(radius)
        ? `You are ${Math.round(metres)} m from this pin — ${
            inside ? 'inside' : 'outside'
          } the ${Math.round(radius)} m radius.`
        : `You are ${Math.round(metres)} m from this pin.`,
    };
  })();

  return (
    <Screen>
      <Banner
        icon="navigate-outline"
        text="The lindo — the site pin and radius guards use to clock in. Set it once per site."
      />
      {!online ? (
        <Banner tone="warn" icon="cloud-offline-outline" text="Offline — saving is closed." />
      ) : null}
      {notice ? (
        <Banner tone="ok" icon="checkmark-outline" text={notice} />
      ) : null}
      {error ? <Banner tone="error" icon="alert-circle" text={error} /> : null}

      {editing ? (
        <>
          <Section title={`${editing.code} — ${editing.name}`} icon="location-outline" />
          <Card>
            <Field
              icon="pin-outline"
              placeholder="Latitude (-90 to 90)"
              value={latText}
              onChangeText={setLatText}
              keyboardType="numbers-and-punctuation"
            />
            <Field
              icon="pin-outline"
              placeholder="Longitude (-180 to 180)"
              value={lonText}
              onChangeText={setLonText}
              keyboardType="numbers-and-punctuation"
            />
            <Field
              icon="resize-outline"
              placeholder={`Radius in metres (${MIN_RADIUS_M}–${MAX_RADIUS_M})`}
              value={radiusText}
              onChangeText={setRadiusText}
              keyboardType="number-pad"
            />
            <Button
              label="Use current GPS"
              icon="locate-outline"
              tone="ghost"
              busy={gpsBusy}
              onPress={() => void onUseGps()}
            />
            {gps ? (
              <Text style={styles.gpsLabel}>
                GPS {gps.latitude.toFixed(5)}, {gps.longitude.toFixed(5)}
                {gps.accuracyMeters != null ? ` ±${Math.round(gps.accuracyMeters)}m` : ''}
              </Text>
            ) : null}
            {status ? <Text style={styles.statusLabel}>{status.text}</Text> : null}
            <Text style={styles.hint}>
              The pin needs both coordinates. The radius is a whole number of
              metres between {MIN_RADIUS_M} and {MAX_RADIUS_M}.
            </Text>
            <Button
              label="Save geofence"
              icon="checkmark-outline"
              disabled={!online}
              busy={saveBusy}
              onPress={() => void onSave()}
            />
            <Button
              label="Back to sites"
              icon="chevron-back-outline"
              tone="ghost"
              onPress={() => {
                setEditing(null);
                setError(null);
              }}
            />
          </Card>
        </>
      ) : (
        <>
          <Section title="Your sites" icon="business-outline" />
          {sites.length === 0 ? (
            <Card>
              <Empty
                icon="business-outline"
                title="No sites assigned"
                body="Ask your manager to assign one or more sites in User access."
              />
            </Card>
          ) : (
            sites.map((site) => (
              <Pressable
                key={site.id}
                accessibilityRole="button"
                onPress={() => openEditor(site)}
                style={({ pressed }) => [styles.row, pressed && { opacity: 0.9 }]}
              >
                <View style={styles.rowIcon}>
                  <Ionicons name="location-outline" size={20} color={colors.accentInk} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>
                    {site.code} — {site.name}
                  </Text>
                  <Text style={styles.rowHint}>
                    {site.latitude == null || site.longitude == null
                      ? 'No pin set'
                      : `${site.latitude.toFixed(5)}, ${site.longitude.toFixed(5)}`}{' '}
                    · {site.geofenceRadiusM} m radius
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color="#638781" />
              </Pressable>
            ))
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.paper,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 14,
  },
  rowIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: '#DCF2E9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  rowHint: { color: colors.muted, fontSize: 12, marginTop: 2 },
  gpsLabel: { color: colors.muted, fontSize: 12 },
  statusLabel: { color: colors.accentInk, fontSize: 13, fontWeight: '600' },
  hint: { color: colors.muted, fontSize: 12, lineHeight: 16 },
});
