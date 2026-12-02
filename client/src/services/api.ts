const API_BASE = import.meta.env.VITE_API_URL || "/api";

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;
  constructor(message: string, status: number, code?: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function apiRequest<T = any>(
  path: string,
  options: RequestInit & { isFormData?: boolean } = {}
): Promise<T> {
  const { isFormData, headers: customHeaders, ...rest } = options;
  const token = localStorage.getItem("sehatstock_token");

  const headers: Record<string, string> = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(customHeaders as Record<string, string>),
  };

  const res = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    headers,
    ...rest,
  });

  const contentType = res.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    if (!res.ok) throw new ApiError(`Request failed (${res.status})`, res.status);
    return (await res.text()) as unknown as T;
  }

  const json = await res.json();
  if (!res.ok || json.success === false) {
    throw new ApiError(
      json.error || `Request failed with status ${res.status}`,
      res.status,
      json.code,
      json.details
    );
  }
  return json;
}
