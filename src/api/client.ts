// Points at the same backend your website already talks
export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://backend-production-8744.up.railway.app/api';

export class ApiError extends Error {
  constructor(public status: number, message: string, public data?: unknown, public retryAfterSeconds?: number) {
    super(message);
  }
}

// This SDK's global `fetch` resolves to Expo's own "winter" runtime
export async function createUploadFormData(fieldName: string, fileUri: string, fileName: string, mimeType: string): Promise<FormData> {
  const fileResponse = await fetch(fileUri);
  const blob = await fileResponse.blob();
  const typedBlob = blob.slice(0, blob.size, mimeType);
  const formData = new FormData();
  formData.append(fieldName, typedBlob, fileName);
  return formData;
}

// Called when a signed-in request comes back 401: the server has ended that session
type SessionExpiredListener = (rejectedToken: string) => void;
const sessionExpiredListeners = new Set<SessionExpiredListener>();
export function onSessionExpired(listener: SessionExpiredListener): () => void {
  sessionExpiredListeners.add(listener);
  return () => {
    sessionExpiredListeners.delete(listener);
  };
}

export async function apiFetch<T>(path: string, options: RequestInit = {}, token?: string | null): Promise<T> {
  const headers: Record<string, string> = {
    ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${API_BASE_URL}${path}`, { ...options, headers });
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;

  if (!response.ok) {
    const retryAfterHeader = response.headers.get('Retry-After');
    const retryAfterSeconds = retryAfterHeader ? Number(retryAfterHeader) : undefined;
    if (response.status === 401 && token) {
      sessionExpiredListeners.forEach((listener) => listener(token));
    }
    throw new ApiError(response.status, data?.error ?? 'Something went wrong.', data, retryAfterSeconds);
  }
  return data as T;
}
