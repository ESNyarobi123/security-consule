import { useCallback, useState } from 'react';
import { Text } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useOnline } from '@/hooks/useOnline';
import {
  enqueueIncidentReport,
  listIncidentCategories,
  type IncidentCategoryOption,
  type IncidentSeverity,
} from '@/services/field';
import { formatGpsLabel } from '@/services/location';
import { flushOutbox, outcomeCopy } from '@/services/sync';
import { colors } from '@/ui/theme';
import {
  Section,
  Card,
  Banner,
  Button,
  Choice,
  Choices,
  Field,
  Screen,
} from '@/ui/ui';

const SEVERITIES: IncidentSeverity[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

export default function IncidentScreen() {
  const online = useOnline();
  const [categories, setCategories] = useState<IncidentCategoryOption[]>([]);
  const [category, setCategory] = useState('SECURITY_BREACH');
  const [choosing, setChoosing] = useState(false);
  const [query, setQuery] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [severity, setSeverity] = useState<IncidentSeverity>('MEDIUM');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!online) return;
      void listIncidentCategories()
        .then((rows) => {
          setCategories(rows);
          setCategory((current) =>
            rows.some((r) => r.value === current)
              ? current
              : (rows[0]?.value ?? current),
          );
        })
        .catch(() => undefined);
    }, [online]),
  );

  async function onQueue() {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const { gps } = await enqueueIncidentReport({
        category,
        title,
        description,
        severity,
      });
      const copy = outcomeCopy(
        'Incident sent to the office.',
        'Incident saved on this phone. Send it from More → Sync.',
        formatGpsLabel(gps),
        await flushOutbox(),
      );
      setMessage(copy.message);
      setError(copy.error);
      if (!copy.error) {
        setTitle('');
        setDescription('');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Incident failed');
    } finally {
      setBusy(false);
    }
  }

  const options = categories.length
    ? categories
    : [{ value: category, label: category }];

  return (
    <Screen>
      <Banner
        icon="document-text-outline"
        text="Tell your supervisor what happened. You cannot close your own case. Location is attached for the record."
      />
      {message ? (
        <Banner tone="ok" icon="checkmark-circle" text={message} />
      ) : null}
      {error ? <Banner tone="error" icon="alert-circle" text={error} /> : null}

      <Card>
        <Section title="Report classification" icon="options-outline" />
        <Text style={label}>Category</Text>
        <Button
          label={options.find((o) => o.value === category)?.label ?? category}
          icon={choosing ? 'chevron-up' : 'chevron-down'}
          tone="ghost"
          onPress={() => {
            setChoosing(!choosing);
            setQuery('');
          }}
        />
        {choosing ? (
          <>
            <Field
              icon="search-outline"
              placeholder="Find a category"
              value={query}
              onChangeText={setQuery}
            />
            {!options.some((o) =>
              o.label.toLowerCase().includes(query.trim().toLowerCase()),
            ) ? (
              <Text>No matching categories</Text>
            ) : null}
            <Choices>
              {options
                .filter((o) =>
                  o.label.toLowerCase().includes(query.trim().toLowerCase()),
                )
                .map((item) => (
                  <Choice
                    key={item.value}
                    label={item.label}
                    active={category === item.value}
                    onPress={() => {
                      setCategory(item.value);
                      setChoosing(false);
                    }}
                  />
                ))}
            </Choices>
          </>
        ) : null}

        <Text style={label}>Severity</Text>
        <Choices>
          {SEVERITIES.map((level) => (
            <Choice
              key={level}
              label={level}
              active={severity === level}
              onPress={() => setSeverity(level)}
            />
          ))}
        </Choices>
      </Card>

      <Card>
        <Section title="Incident details" icon="document-text-outline" />
        <Field
          icon="pencil-outline"
          placeholder="Short title"
          value={title}
          onChangeText={setTitle}
        />
        <Field
          icon="reader-outline"
          placeholder="What happened (at least 10 characters)"
          value={description}
          onChangeText={setDescription}
          multiline
          style={{ minHeight: 96, textAlignVertical: 'top' }}
        />
      </Card>

      <Button
        label="Save incident"
        icon="paper-plane-outline"
        busy={busy}
        onPress={() => void onQueue()}
      />
    </Screen>
  );
}

const label = {
  color: colors.ink,
  fontSize: 13,
  fontWeight: '700' as const,
};
