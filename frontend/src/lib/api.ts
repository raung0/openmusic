export const apiUrl = (base: string, path: string) => `${base}/api/v1${path}`;

export async function health(base: string) {
  const response = await fetch(apiUrl(base, "/health"), {
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (!response.ok || (await response.text()).trim() !== "OK")
    throw new Error("Instance health check failed");
}

export async function apiError(response: Response) {
  return (await response.text()) || `Request failed (${response.status})`;
}

export async function postJson(base: string, path: string, body: unknown) {
  const response = await fetch(apiUrl(base, path), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(30000),
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(await apiError(response));
  return response;
}
