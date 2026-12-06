/** Owner tools for the security log, network slow-downs and reversals. All checks happen in the database, not here. */
import { supabase } from '../../services/database';

function client() {
  if (!supabase) throw new Error('The database is not connected yet.');
  return supabase;
}

type Row = Record<string, unknown>;
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const when = (v: unknown) => (typeof v === 'string' ? v : null);

/** The database's own messages for these owner actions are plain English, so they are shown as they are. */
function fail(message: string): Error {
  if (/could not find the function|schema cache/i.test(message)) return new Error('The app and the database are out of step. Deploy the newest app update and run every SQL file in order up to 042, then try again.');
  return new Error(message || 'Something went wrong.');
}

async function call(name: string, args?: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await client().rpc(name, args);
  if (error) throw fail(error.message);
  return data;
}

export interface SecuritySettings {
  enabled: boolean;
  windowMinutes: number;
  threshold: number;
  restrictionDays: number;
  slowGapSeconds: number;
}

export async function getSecuritySettings(): Promise<SecuritySettings> {
  const data = (await call('owner_get_security_settings')) as Row[] | Row | null;
  const r = (Array.isArray(data) ? data[0] : data) ?? {};
  return {
    enabled: r.ip_limits_enabled !== false,
    windowMinutes: Number(r.ip_window_minutes) || 10,
    threshold: Number(r.ip_flag_threshold) || 300,
    restrictionDays: Number(r.ip_restriction_days) || 2,
    slowGapSeconds: Number(r.ip_slow_gap_seconds) || 20,
  };
}

export async function saveSecuritySettings(s: SecuritySettings): Promise<void> {
  await call('owner_set_security_settings', { p_enabled: s.enabled, p_window: s.windowMinutes, p_threshold: s.threshold, p_days: s.restrictionDays, p_gap: s.slowGapSeconds });
}

export interface IpFlag {
  id: string;
  network: string;
  reason: string;
  hits: number;
  createdAt: string;
  expiresAt: string;
  liftedAt: string | null;
  liftedBy: string;
  active: boolean;
}

export async function listIpFlags(): Promise<IpFlag[]> {
  const data = ((await call('owner_list_ip_restrictions')) ?? []) as Row[];
  return data.map((r) => ({
    id: str(r.id),
    network: str(r.ip),
    reason: str(r.reason),
    hits: Number(r.hits_when_flagged) || 0,
    createdAt: str(r.created_at),
    expiresAt: str(r.expires_at),
    liftedAt: when(r.lifted_at),
    liftedBy: str(r.lifted_by_name),
    active: r.active === true,
  }));
}

export async function liftIpFlag(id: string): Promise<void> {
  await call('owner_lift_ip_restriction', { p_id: id });
}

export interface TrustedNetwork {
  network: string;
  note: string;
  createdAt: string;
}

export async function listTrustedNetworks(): Promise<TrustedNetwork[]> {
  const data = ((await call('owner_list_trusted_ips')) ?? []) as Row[];
  return data.map((r) => ({ network: str(r.ip), note: str(r.note), createdAt: str(r.created_at) }));
}

export async function addTrustedNetwork(network: string, note: string): Promise<void> {
  await call('owner_add_trusted_ip', { p_ip: network, p_note: note });
}

export async function removeTrustedNetwork(network: string): Promise<void> {
  await call('owner_remove_trusted_ip', { p_ip: network });
}

export async function checkMyNetwork(): Promise<{ network: string; headers: string }> {
  const data = (await call('owner_network_check')) as Row[] | Row | null;
  const r = (Array.isArray(data) ? data[0] : data) ?? {};
  return { network: str(r.network), headers: str(r.header_names) };
}

export interface SecurityEvent {
  id: number;
  createdAt: string;
  kind: string;
  severity: 'info' | 'warning' | 'alert';
  username: string;
  network: string;
  detail: Record<string, unknown>;
}

export async function listSecurityEvents(kind: string, offset: number, limit = 30): Promise<SecurityEvent[]> {
  const data = ((await call('owner_list_security_events', { p_limit: limit, p_offset: offset, p_kind: kind || null })) ?? []) as Row[];
  return data.map((r) => ({
    id: Number(r.id),
    createdAt: str(r.created_at),
    kind: str(r.kind),
    severity: r.severity === 'alert' || r.severity === 'warning' ? r.severity : 'info',
    username: str(r.username),
    network: str(r.ip),
    detail: r.detail && typeof r.detail === 'object' ? (r.detail as Record<string, unknown>) : {},
  }));
}

export interface LedgerRow {
  id: string;
  createdAt: string;
  kind: string;
  amount: number;
  note: string;
  reversed: boolean;
}

export async function findTransactions(username: string): Promise<LedgerRow[]> {
  const data = ((await call('owner_find_transactions', { p_username: username, p_limit: 40 })) ?? []) as Row[];
  return data.map((r) => ({ id: str(r.id), createdAt: str(r.created_at), kind: str(r.kind), amount: Number(r.amount) || 0, note: str(r.note), reversed: r.reversed === true }));
}

export async function reverseTransaction(id: string, reason: string): Promise<void> {
  await call('owner_reverse_transaction', { p_tx: id, p_reason: reason });
}
