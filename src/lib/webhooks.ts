import { apiFetch } from './api';

export interface WebhookEndpoint {
  id: string;
  url: string;
  events: string[];
  description?: string;
  active: boolean;
  secret?: string;
  createdAt: string;
  updatedAt: string;
}

export interface WebhookDelivery {
  id: string;
  endpointId: string;
  event: string;
  status: 'pending' | 'success' | 'failed';
  statusCode?: number;
  attempts: number;
  lastAttemptAt?: string;
  nextAttemptAt?: string;
  responseBody?: string;
  error?: string;
  createdAt: string;
}

export interface CreateWebhookEndpointInput {
  url: string;
  events: string[];
  description?: string;
  active?: boolean;
}

export interface UpdateWebhookEndpointInput {
  url?: string;
  events?: string[];
  description?: string;
  active?: boolean;
}

export interface WebhookDeliveryListParams {
  endpointId?: string;
  status?: WebhookDelivery['status'];
  event?: string;
  limit?: number;
  offset?: number;
}

export async function listWebhookEndpoints(): Promise<WebhookEndpoint[]> {
  return apiFetch<WebhookEndpoint[]>('/webhooks/endpoints');
}

export async function getWebhookEndpoint(id: string): Promise<WebhookEndpoint> {
  return apiFetch<WebhookEndpoint>(`/webhooks/endpoints/${encodeURIComponent(id)}`);
}

export async function createWebhookEndpoint(
  input: CreateWebhookEndpointInput,
): Promise<WebhookEndpoint> {
  return apiFetch<WebhookEndpoint>('/webhooks/endpoints', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateWebhookEndpoint(
  id: string,
  input: UpdateWebhookEndpointInput,
): Promise<WebhookEndpoint> {
  return apiFetch<WebhookEndpoint>(`/webhooks/endpoints/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export async function deleteWebhookEndpoint(id: string): Promise<void> {
  await apiFetch<void>(`/webhooks/endpoints/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function rotateWebhookSecret(id: string): Promise<WebhookEndpoint> {
  return apiFetch<WebhookEndpoint>(
    `/webhooks/endpoints/${encodeURIComponent(id)}/rotate-secret`,
    { method: 'POST' },
  );
}

export async function listWebhookDeliveries(
  params: WebhookDeliveryListParams = {},
): Promise<WebhookDelivery[]> {
  const query = new URLSearchParams();
  if (params.endpointId) query.set('endpointId', params.endpointId);
  if (params.status) query.set('status', params.status);
  if (params.event) query.set('event', params.event);
  if (params.limit !== undefined) query.set('limit', String(params.limit));
  if (params.offset !== undefined) query.set('offset', String(params.offset));
  const qs = query.toString();
  return apiFetch<WebhookDelivery[]>(`/webhooks/deliveries${qs ? `?${qs}` : ''}`);
}

export async function getWebhookDelivery(id: string): Promise<WebhookDelivery> {
  return apiFetch<WebhookDelivery>(`/webhooks/deliveries/${encodeURIComponent(id)}`);
}

export async function retryWebhookDelivery(id: string): Promise<WebhookDelivery> {
  return apiFetch<WebhookDelivery>(
    `/webhooks/deliveries/${encodeURIComponent(id)}/retry`,
    { method: 'POST' },
  );
}