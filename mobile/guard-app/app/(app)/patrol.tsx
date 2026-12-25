import { useCallback, useState } from 'react';
import { Text } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useOnline } from '@/hooks/useOnline';
import {
  enqueuePatrolIssueReport,
  enqueuePatrolRouteScan,
  formatGpsLabel,
  listPatrolRoutes,
  type PatrolIssueSeverity,
  type PatrolRouteSummary,
} from '@/services/patrol';
import { resolveDemoSite } from '@/services/sites';
import { flushOutbox, outcomeCopy } from '@/services/sync';
import { colors } from '@/ui/theme';
import {
  Section,
  Banner,
  Button,
  Card,
  Choice,
  Choices,
  Field,
  Screen,
} from '@/ui/ui';

export default function PatrolScreen() {
  const online = useOnline();
  const [routes, setRoutes] = useState<PatrolRouteSummary[]>([]);
  const [siteLabel, setSiteLabel] = useState('');
  const [routeId, setRouteId] = useState('');
  const [checkpointId, setCheckpointId] = useState('');
  const [token, setToken] = useState('');
  const [issueOpen, setIssueOpen] = useState(false);
  const [issueTitle, setIssueTitle] = useState('');
  const [issueDescription, setIssueDescription] = useState('');
  const [severity, setSeverity] = useState<PatrolIssueSeverity>('MEDIUM');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadRoutes = useCallback(async () => {
    setError(null);
    try {
      const site = await resolveDemoSite();
      setSiteLabel(`${site.name} · ${site.code}`);
      // Online duty must not revive a cached demo route after the office
      // deleted it. The phone copy is only for a genuine offline gap.
      const list = await listPatrolRoutes(site.id, { allowCache: !online });
      setRoutes(list);
      setRouteId((current) =>
        list.some((route) => route.id === current)
          ? current
          : list[0]?.id || '',
      );
      setCheckpointId((current) => {
        const route =
          list.find((item) => item.id === current) ?? list[0] ?? null;
        const checkpoints = route?.checkpoints ?? [];
        return checkpoints.some((checkpoint) => checkpoint.id === current)
          ? current
          : checkpoints[0]?.id || '';
      });
    } catch (e) {
      setRoutes([]);
      setError(
        e instanceof Error
          ? e.message
          : 'Patrol routes are unavailable. Open this screen online once to keep a copy.',
      );
    }
  }, [online]);

  useFocusEffect(
    useCallback(() => {
      void loadRoutes();
    }, [loadRoutes]),
  );

  const selectedRoute = routes.find((route) => route.id === routeId);
  const selectedCheckpoint = selectedRoute?.checkpoints.find(
    (checkpoint) => checkpoint.id === checkpointId,
  );

  function selectRoute(route: PatrolRouteSummary) {
    setRouteId(route.id);
    setCheckpointId(route.checkpoints[0]?.id ?? '');
    setToken('');
  }

  async function onQueueScan() {
    if (!selectedRoute || !selectedCheckpoint) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const { gps } = await enqueuePatrolRouteScan(
        selectedRoute,
        selectedCheckpoint,
        token,
      );
      const copy = outcomeCopy(
        `Scan for ${selectedCheckpoint.code} sent to the office.`,
        `Scan for ${selectedCheckpoint.code} saved on this phone. Send it from More → Sync.`,
        formatGpsLabel(gps),
        await flushOutbox(),
      );
      setMessage(copy.message);
      setError(copy.error);
      if (!copy.error) setToken('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Patrol scan failed');
    } finally {
      setBusy(false);
    }
  }

  async function onQueueIssue() {
    if (!selectedRoute) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const { gps } = await enqueuePatrolIssueReport({
        route: selectedRoute,
        checkpointId: selectedCheckpoint?.id,
        title: issueTitle,
        description: issueDescription,
        severity,
      });
      const copy = outcomeCopy(
        'Issue sent to the office.',
        'Issue saved on this phone. Send it from More → Sync.',
        formatGpsLabel(gps),
        await flushOutbox(),
      );
      setMessage(copy.message);
      setError(copy.error);
      if (!copy.error) {
        setIssueTitle('');
        setIssueDescription('');
        setIssueOpen(false);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Patrol issue failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Banner
        icon="walk-outline"
        text="Choose the route and checkpoint, then enter the code on the QR or NFC tag. Routes stay on the phone for offline duty."
      />
      {message ? (
        <Banner tone="ok" icon="checkmark-circle" text={message} />
      ) : null}
      {error ? <Banner tone="error" icon="alert-circle" text={error} /> : null}

      <Card>
        <Section title="Patrol assignment" icon="map-outline" />
        {siteLabel ? (
          <Text style={{ color: colors.ink, fontSize: 15, fontWeight: '700' }}>
            {siteLabel}
          </Text>
        ) : null}
        <Text style={label}>Route</Text>
        {routes.length === 0 ? (
          <Text style={{ color: colors.muted, fontSize: 13 }}>
            {online
              ? `No active patrol route${siteLabel ? ` for ${siteLabel}` : ' for this site'}.`
              : 'Offline. Open this screen online once so the routes can be kept on the phone.'}
          </Text>
        ) : (
          <Choices>
            {routes.map((route) => (
              <Choice
                key={route.id}
                label={route.name}
                active={route.id === routeId}
                onPress={() => selectRoute(route)}
              />
            ))}
          </Choices>
        )}

        <Text style={label}>Checkpoint</Text>
        <Choices>
          {(selectedRoute?.checkpoints ?? []).map((checkpoint) => (
            <Choice
              key={checkpoint.id}
              label={checkpoint.code}
              active={checkpoint.id === checkpointId}
              onPress={() => {
                setCheckpointId(checkpoint.id);
                setToken('');
              }}
            />
          ))}
        </Choices>
      </Card>

      <Card>
        <Section title="Checkpoint scan" icon="scan-outline" />
        <Text style={label}>QR or NFC code</Text>
        <Field
          icon="qr-code-outline"
          value={token}
          onChangeText={setToken}
          autoCapitalize="characters"
          autoCorrect={false}
          placeholder="Enter the code on the tag"
        />
        <Text style={{ color: colors.muted, fontSize: 12 }}>
          {routes.length > 0
            ? `${routes.length} route${routes.length === 1 ? '' : 's'} ${online ? 'from the office' : 'saved on this phone'}`
            : ''}
        </Text>

        <Button
          label="Save checkpoint scan"
          icon="scan-outline"
          busy={busy}
          disabled={!token.trim() || !selectedCheckpoint}
          onPress={() => void onQueueScan()}
        />
      </Card>

      <Button
        tone="ghost"
        label={
          issueOpen ? 'Close issue form' : 'Report a problem on this route'
        }
        icon="warning-outline"
        disabled={!selectedRoute || busy}
        onPress={() => setIssueOpen((open) => !open)}
      />

      {issueOpen ? (
        <Card>
          <Field
            icon="pencil-outline"
            value={issueTitle}
            onChangeText={setIssueTitle}
            placeholder="What is wrong?"
          />
          <Field
            icon="reader-outline"
            value={issueDescription}
            onChangeText={setIssueDescription}
            placeholder="Describe what you saw"
            multiline
            style={{ minHeight: 88, textAlignVertical: 'top' }}
          />
          <Choices>
            {(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const).map((level) => (
              <Choice
                key={level}
                label={level}
                active={severity === level}
                onPress={() => setSeverity(level)}
              />
            ))}
          </Choices>
          <Button
            label="Save issue"
            icon="paper-plane-outline"
            busy={busy}
            disabled={!issueTitle.trim() || !issueDescription.trim()}
            onPress={() => void onQueueIssue()}
          />
        </Card>
      ) : null}

      <Button
        tone="ghost"
        label="Refresh routes"
        icon="refresh-outline"
        disabled={!online || busy}
        onPress={() => void loadRoutes()}
      />
    </Screen>
  );
}

const label = {
  color: colors.ink,
  fontSize: 13,
  fontWeight: '700' as const,
};
