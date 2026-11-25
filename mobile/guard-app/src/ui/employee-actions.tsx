import { useCallback, useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { apiRequest } from '@/services/api';
import {
  date,
  friendly,
  itemLoans,
  money,
  type Entry,
} from '@/services/employee';
import { Banner, Button, Card, Choice, Choices, Field, Section } from './ui';
import { colors } from './theme';

type Option = { id: string; name: string };
const cashKinds = [
  'TRANSPORT',
  'STATIONERY',
  'COMMUNICATION',
  'MEALS',
  'OTHER',
];
const loanKinds = [
  'CASH',
  ...itemLoans,
  'EMERGENCY',
  'SALARY_ADVANCE',
  'TRANSPORT_SUPPORT',
  'MEDICAL_SUPPORT',
  'OTHER',
];
const post = <T,>(path: string, body: object = {}) =>
  apiRequest<T>(path, { method: 'POST', body });

export function EmployeeActions({
  service,
  refresh,
}: {
  service: 'leave' | 'cash' | 'loans';
  refresh: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [options, setOptions] = useState<Option[]>([]);
  const [branches, setBranches] = useState<Option[]>([]);
  const [branch, setBranch] = useState('');
  const [department, setDepartment] = useState('');
  const [kind, setKind] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [count, setCount] = useState('');
  const [amount, setAmount] = useState('');
  const [purpose, setPurpose] = useState('');
  const [item, setItem] = useState('');
  const leave = service === 'leave';
  const loan = service === 'loans';
  const label = leave
    ? 'Apply for leave'
    : loan
      ? 'Apply for a loan'
      : 'Request petty cash';
  async function begin() {
    setBusy(true);
    setError('');
    try {
      const kinds = leave
        ? await apiRequest<Option[]>('/ess/leave/types')
        : (loan ? loanKinds : cashKinds).map((id) => ({
            id,
            name: friendly(id),
          }));
      if (!loan && !leave)
        setBranches(
          await apiRequest<Option[]>('/enterprise/branches').catch(() => []),
        );
      setOptions(kinds);
      setKind(kinds[0]?.id ?? '');
      setOpen(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load options');
    } finally {
      setBusy(false);
    }
  }
  async function submit() {
    setBusy(true);
    setError('');
    try {
      if (leave && (![start, end].every(isDate) || end < start))
        throw new Error(
          'Enter valid dates in YYYY-MM-DD order. The end date must be on or after the start.',
        );
      if (!leave && !(Number.isFinite(Number(amount)) && Number(amount) > 0))
        throw new Error('Enter a positive amount.');
      if (
        (leave || loan) &&
        !(Number.isInteger(Number(count)) && Number(count) > 0)
      )
        throw new Error(
          'Enter a positive number of ' + (leave ? 'days.' : 'months.'),
        );
      if (leave)
        await post('/ess/leave/requests', {
          leaveTypeId: kind,
          startDate: start,
          endDate: end,
          days: Number(count),
          reason: purpose.trim(),
        });
      else if (loan)
        await post('/ess/loans', {
          loanType: kind,
          principalAmount: Number(amount),
          termMonths: Number(count),
          purpose: purpose.trim() || undefined,
          itemName: itemLoans.includes(kind) ? item.trim() : undefined,
        });
      else
        await post('/ess/petty-cash', {
          amount: Number(amount),
          purpose: purpose.trim(),
          category: kind,
          department: department.trim() || undefined,
          branchId: branch || undefined,
        });
      setOpen(false);
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Submission failed');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {error ? (
        <Banner tone="error" icon="alert-circle-outline" text={error} />
      ) : null}
      {open ? (
        <Card>
          <Section icon="create-outline" title={label} />
          <Choices>
            {options.map((o) => (
              <Choice
                key={o.id}
                active={kind === o.id}
                label={o.name}
                onPress={() => setKind(o.id)}
              />
            ))}
          </Choices>
          {leave ? (
            <>
              <Field
                placeholder="Start date (YYYY-MM-DD)"
                value={start}
                onChangeText={setStart}
              />
              <Field
                placeholder="End date (YYYY-MM-DD)"
                value={end}
                onChangeText={setEnd}
              />
            </>
          ) : (
            <Field
              placeholder="Amount (TZS)"
              keyboardType="decimal-pad"
              value={amount}
              onChangeText={setAmount}
            />
          )}
          {leave || loan ? (
            <Field
              placeholder={
                leave ? 'Days requested' : 'Repayment period (months)'
              }
              value={count}
              keyboardType="number-pad"
              onChangeText={setCount}
            />
          ) : (
            <>
              <Field
                placeholder="Department (optional)"
                value={department}
                onChangeText={setDepartment}
              />
              {branches.length ? (
                <Choices>
                  <Choice
                    label="Default branch"
                    active={!branch}
                    onPress={() => setBranch('')}
                  />
                  {branches.map((b) => (
                    <Choice
                      key={b.id}
                      label={b.name}
                      active={branch === b.id}
                      onPress={() => setBranch(b.id)}
                    />
                  ))}
                </Choices>
              ) : null}
            </>
          )}
          {loan && itemLoans.includes(kind) ? (
            <Field
              placeholder="Item name"
              value={item}
              onChangeText={setItem}
            />
          ) : null}
          <Field
            placeholder={loan ? 'Purpose (optional)' : 'Reason for request'}
            value={purpose}
            onChangeText={setPurpose}
            multiline
          />
          <Button
            label="Submit request"
            icon="send-outline"
            busy={busy}
            disabled={
              !kind ||
              (!loan && !purpose.trim()) ||
              (loan && itemLoans.includes(kind) && !item.trim())
            }
            onPress={() => void submit()}
          />
          <Button
            label="Cancel"
            tone="ghost"
            disabled={busy}
            onPress={() => setOpen(false)}
          />
        </Card>
      ) : (
        <Button
          icon="add"
          label={label}
          busy={busy}
          onPress={() => void begin()}
        />
      )}
    </>
  );
}

function isDate(value: string) {
  const parsed = new Date(value + 'T00:00:00Z');
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

type Statement = {
  totalPaid: number;
  outstandingBalance: number;
  installments: {
    installmentNumber: number;
    dueDate: string;
    amountDue: number;
    amountPaid: number;
    status: string;
  }[];
};
export function LoanActions({
  entry,
  refresh,
}: {
  entry: Entry;
  refresh: () => void;
}) {
  const [statement, setStatement] = useState<Statement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function act(acknowledge: boolean) {
    setBusy(true);
    setError('');
    const base = '/ess/loans/' + encodeURIComponent(entry.id);
    try {
      if (acknowledge) {
        await post(base + '/acknowledge');
        refresh();
      } else
        setStatement(
          statement ? null : await apiRequest<Statement>(base + '/statement'),
        );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load loan');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button
        label={statement ? 'Close statement' : 'View statement'}
        icon="receipt-outline"
        tone="ghost"
        disabled={busy}
        onPress={() => void act(false)}
      />
      {statement ? (
        <>
          <Banner
            icon="cash-outline"
            text={
              'Paid ' +
              money(statement.totalPaid) +
              ' · Outstanding ' +
              money(statement.outstandingBalance)
            }
          />
          {statement.installments.map((i) => (
            <Text key={i.installmentNumber} style={{ color: colors.ink }}>
              {date(i.dueDate)} · {money(i.amountDue)} · {friendly(i.status)}
            </Text>
          ))}
        </>
      ) : null}
      {entry.canAcknowledge ? (
        <Button
          label="Confirm item received"
          disabled={busy}
          onPress={() => void act(true)}
        />
      ) : null}
      {error ? (
        <Banner tone="error" icon="alert-circle-outline" text={error} />
      ) : null}
    </>
  );
}

export function AccountSecurity() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [secret, setSecret] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [revision, retry] = useState(0);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      setSecret('');
      setCode('');
      setError('');
      setEnabled(null);
      void apiRequest<{ mfaEnabled: boolean }>('/auth/mfa/status')
        .then((r) => {
          if (active) setEnabled(r.mfaEnabled);
        })
        .catch((e) => {
          if (active) setError(e.message);
        });
      return () => {
        active = false;
      };
    }, [revision]),
  );
  async function act() {
    setBusy(true);
    setError('');
    try {
      if (!enabled && !secret)
        setSecret((await post<{ secret: string }>('/auth/mfa/setup')).secret);
      else {
        const result = await post<{ mfaEnabled: boolean }>(
          '/auth/mfa/' + (enabled ? 'disable' : 'enable'),
          { code },
        );
        setEnabled(result.mfaEnabled);
        setSecret('');
        setCode('');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update security');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card>
      {error ? (
        <Banner tone="error" icon="alert-circle-outline" text={error} />
      ) : null}
      {enabled === null ? (
        error ? (
          <Button label="Try again" onPress={() => retry((n) => n + 1)} />
        ) : (
          <ActivityIndicator />
        )
      ) : (
        <>
          <Banner
            icon="shield-checkmark-outline"
            text={'Authenticator verification is ' + (enabled ? 'on.' : 'off.')}
          />
          {secret ? (
            <>
              <Text>Enter this setup key in your authenticator app.</Text>
              <Text selectable style={{ fontWeight: '700' }}>
                {secret}
              </Text>
            </>
          ) : null}
          {enabled || secret ? (
            <Field
              placeholder="6-digit authenticator code"
              value={code}
              onChangeText={setCode}
              maxLength={6}
              keyboardType="number-pad"
            />
          ) : null}
          <Button
            label={
              enabled
                ? 'Turn off verification'
                : secret
                  ? 'Verify and enable'
                  : 'Set up authenticator'
            }
            busy={busy}
            disabled={Boolean(enabled || secret) && !/^\d{6}$/.test(code)}
            onPress={() => void act()}
          />
        </>
      )}
    </Card>
  );
}
