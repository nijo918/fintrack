import type {
  BillStatus,
  Currency,
  PayRecurringBillResponse,
  RecurrenceCadence,
  RecurringBillItem,
} from './types';

export interface CreateRecurringBillPayload {
  accountId: string;
  categoryId?: string;
  name: string;
  provider?: string;
  currency: Currency;
  amount: number;
  cadence: RecurrenceCadence;
  dayOfMonth?: number;
  nextDueDate: string;
  autoPost?: boolean;
}

export interface UpdateRecurringBillPayload {
  accountId?: string;
  categoryId?: string;
  name?: string;
  provider?: string;
  currency?: Currency;
  amount?: number;
  cadence?: RecurrenceCadence;
  dayOfMonth?: number;
  nextDueDate?: string;
  autoPost?: boolean;
  isActive?: boolean;
}

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') ?? 'http://localhost:3001/api';

function extractToken(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      for (const k of ['accessToken', 'token', 'access_token']) {
        if (typeof parsed[k] === 'string' && parsed[k]) return parsed[k];
      }
    } catch {
      return null;
    }
  }
  return trimmed;
}

function resolveToken(explicitToken?: string): string | null {
  if (explicitToken) return explicitToken;
  if (typeof window === 'undefined') return null;

  const keys = [
    'token',
    'accessToken',
    'fintrack_token',
    'fintrack.session',
    'fintrack_session',
  ];
  for (const key of keys) {
    const found = extractToken(window.localStorage.getItem(key));
    if (found) return found;
  }
  return null;
}

function getAuthHeaders(token?: string): HeadersInit {
  const resolved = resolveToken(token);
  return {
    'Content-Type': 'application/json',
    ...(resolved ? { Authorization: `Bearer ${resolved}` } : {}),
  };
}

async function parseJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Request failed with status ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const recurringBillsApi = {
  list(token?: string): Promise<RecurringBillItem[]> {
    return fetch(`${API_BASE}/recurring-bills`, {
      headers: getAuthHeaders(token),
      cache: 'no-store',
    }).then((r) => parseJson<RecurringBillItem[]>(r));
  },

  create(
    payload: CreateRecurringBillPayload,
    token?: string,
  ): Promise<RecurringBillItem> {
    return fetch(`${API_BASE}/recurring-bills`, {
      method: 'POST',
      headers: getAuthHeaders(token),
      body: JSON.stringify(payload),
    }).then((r) => parseJson<RecurringBillItem>(r));
  },

  update(
    id: string,
    payload: UpdateRecurringBillPayload,
    token?: string,
  ): Promise<RecurringBillItem> {
    return fetch(`${API_BASE}/recurring-bills/${id}`, {
      method: 'PATCH',
      headers: getAuthHeaders(token),
      body: JSON.stringify(payload),
    }).then((r) => parseJson<RecurringBillItem>(r));
  },

  pay(
    id: string,
    clientId?: string,
    token?: string,
  ): Promise<PayRecurringBillResponse> {
    const idempotencyKey =
      clientId ??
      (typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `bill-pay-${id}-${Date.now()}`);

    return fetch(`${API_BASE}/recurring-bills/${id}/pay`, {
      method: 'POST',
      headers: {
        ...getAuthHeaders(token),
        'x-client-id': idempotencyKey,
      },
    }).then((r) => parseJson<PayRecurringBillResponse>(r));
  },

  remove(id: string, token?: string): Promise<{ deleted: boolean; id: string }> {
    return fetch(`${API_BASE}/recurring-bills/${id}`, {
      method: 'DELETE',
      headers: getAuthHeaders(token),
    }).then((r) => parseJson<{ deleted: boolean; id: string }>(r));
  },
};

export function billStatusLabel(status: BillStatus): string {
  switch (status) {
    case 'OVERDUE':
      return 'Overdue';
    case 'DUE_SOON':
      return 'Due soon';
    case 'PAUSED':
      return 'Paused';
    case 'UPCOMING':
      return 'Upcoming';
  }
}