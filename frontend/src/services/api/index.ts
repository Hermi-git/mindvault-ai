import { apiClient } from './client';

export { API_URL, errorMessage } from './client';

export type Role = 'owner' | 'admin' | 'member' | 'viewer';
export type DocumentStatus = 'pending' | 'processing' | 'ready' | 'failed';

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

export interface TokenPair {
  access_token: string;
  refresh_token: string;
}

export interface MfaChallenge {
  status: 'MFA_REQUIRED';
  mfa_attempt_token: string;
  expires_in_seconds: number;
}

export interface Profile {
  user_id: string;
  email: string;
  full_name: string;
  role: Role;
  mfa_enabled: boolean;
  org_id: string;
  org_name: string;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  role: string;
}

export interface Member {
  user_id: string;
  full_name: string | null;
  email: string | null;
  role: 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER';
  status: 'ACTIVE' | 'SUSPENDED' | 'INVITED';
}

export interface InvitationPreview {
  email: string;
  role: string;
  organization_name: string;
  has_account: boolean;
}

export interface VaultDocument {
  id: string;
  title: string;
  source_type: string;
  status: DocumentStatus;
  chunk_count: number;
  token_count: number;
  error_message: string | null;
  created_at: string | null;
}

export interface Passage {
  id: string;
  chunk_index: number;
  content: string;
  page_start: number | null;
  page_end: number | null;
  line_start: number | null;
  line_end: number | null;
}

export interface Citation {
  number: number;
  source: string;
  document_id: string | null;
  chunk_index: number | null;
  page_number: number | null;
  line_from: number | null;
  line_to: number | null;
  text: string;
  score: number;
}

export interface SearchHit {
  id: string;
  text: string;
  retrieval_sources: string[];
  citation: Citation;
}

export interface ChatSession {
  id: string;
  title: string;
  created_at: string | null;
  last_message_at: string | null;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations: Citation[];
  saved: boolean;
  /** The person stopped it before it was finished. */
  stopped: boolean;
  model: string | null;
}

export interface ModelProvider {
  id: string;
  name: string;
  /** The first one is the default. Empty until there is a key. */
  models: string[];
  /** Set when the person added a key of their own. */
  key_last_four: string | null;
  problem: string | null;
}

export interface SavedAnswer {
  id: string;
  session_id: string;
  question: string;
  answer: string;
  citations: Citation[];
  saved_at: string | null;
}

export interface ActivityDay {
  date: string;
  questions: number;
  uploads: number;
  tokens: number;
}

export interface TopicMap {
  documents: {
    id: string;
    title: string;
    source_type: string;
    chunk_count: number;
    topics: string[];
  }[];
  links: { source: string; target: string; strength: number; topics: string[] }[];
}

export interface Usage {
  period_start: string;
  total_tokens: number;
  total_documents: number;
  total_events: number;
}

const get = async <T>(url: string, params?: object) =>
  (await apiClient.get<T>(url, { params })).data;
const post = async <T = void>(url: string, body?: unknown) =>
  (await apiClient.post<T>(url, body)).data;

export const authApi = {
  login: (body: { email: string; password: string; org_slug?: string }) =>
    post<TokenPair | MfaChallenge>('/auth/login', body),
  verifyMfa: (body: { mfa_attempt_token: string; code: string }) =>
    post<TokenPair>('/auth/mfa/verify', body),
  register: (body: {
    email: string;
    password: string;
    full_name: string;
    organization_name: string;
  }) => post('/auth/register', body),
  logout: () => post('/auth/logout'),
  profile: () => get<Profile>('/auth/me/profile'),
  organizations: () => get<Page<Organization>>('/auth/me/orgs', { page_size: 100 }),
  switchOrg: (orgId: string) => post<TokenPair>('/auth/switch-org', { target_org_id: orgId }),
  enrollMfa: () => post<{ secret: string; provisioning_uri: string }>('/auth/mfa/enroll'),
  enableMfa: (code: string) => post('/auth/mfa/enable', { code }),
};

export const invitationApi = {
  preview: (token: string) =>
    post<InvitationPreview>('/auth/invitations/preview', {
      invitation_token: token,
    }),
  accept: (token: string) => post('/auth/invitations/accept', { invitation_token: token }),
  register: (body: { invitation_token: string; password: string; full_name: string }) =>
    post<{ default_org_id: string }>('/auth/invitations/register', body),
};

export const memberApi = {
  list: (orgId: string, page: number) =>
    get<Page<Member>>(`/auth/orgs/${orgId}/members`, { page, page_size: 50 }),
  invite: (orgId: string, body: { email: string; role: string }) =>
    post<{ invite_url: string }>(`/auth/orgs/${orgId}/invite`, body),
  update: async (orgId: string, userId: string, body: { role?: string; status?: string }) => {
    await apiClient.patch(`/auth/orgs/${orgId}/members/${userId}`, body);
  },
  remove: async (orgId: string, userId: string) => {
    await apiClient.delete(`/auth/orgs/${orgId}/members/${userId}`);
  },
};

export const documentApi = {
  list: (params: {
    page?: number;
    page_size?: number;
    status?: DocumentStatus;
    title?: string;
  }) => get<Page<VaultDocument>>('/documents', params),
  map: () => get<TopicMap>('/documents/map'),
  get: (id: string) => get<VaultDocument>(`/documents/${id}`),
  passages: (id: string) => get<{ items: Passage[]; total: number }>(`/documents/${id}/chunks`),
  upload: async (file: File, onProgress: (share: number) => void) => {
    const form = new FormData();
    form.append('file', file);
    const { data } = await apiClient.post<VaultDocument>('/documents', form, {
      timeout: 0,
      onUploadProgress: ({ progress }) => onProgress(progress ?? 0),
    });
    return data;
  },
  reprocess: (id: string) => post<VaultDocument>(`/documents/${id}/reprocess`),
  remove: async (id: string) => {
    await apiClient.delete(`/documents/${id}`);
  },
};

export const searchApi = {
  search: (query: string, topK: number) =>
    post<{ items: SearchHit[]; total: number }>('/search', { query, top_k: topK }),
};

export const chatApi = {
  list: () => get<Page<ChatSession>>('/chats', { page_size: 100 }),
  get: (id: string) => get<{ session: ChatSession; messages: ChatMessage[] }>(`/chats/${id}`),
  rename: async (id: string, title: string) => {
    await apiClient.patch(`/chats/${id}`, { title });
  },
  remove: async (id: string) => {
    await apiClient.delete(`/chats/${id}`);
  },
  saved: () => get<{ items: SavedAnswer[] }>('/chats/saved'),
  save: async (id: string, messageId: string, saved: boolean) => {
    await apiClient.patch(`/chats/${id}/messages/${messageId}`, { saved });
  },
};

export const modelApi = {
  list: () => get<{ providers: ModelProvider[] }>('/models'),
  saveKey: async (providerId: string, key: string) => {
    await apiClient.put(`/models/keys/${providerId}`, { api_key: key });
  },
  removeKey: async (providerId: string) => {
    await apiClient.delete(`/models/keys/${providerId}`);
  },
};

export const usageApi = {
  month: () => get<Usage>('/usage'),
  activity: (days: number) => get<{ items: ActivityDay[] }>('/usage/activity', { days }),
};
