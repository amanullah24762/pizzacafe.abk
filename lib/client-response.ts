export type ApiResponse = { ok?: boolean; message?: string; [key: string]: unknown };

export async function readJsonResponse(response: Response): Promise<ApiResponse> {
  const body = await response.text();
  if (!body.trim()) {
    return {
      ok: false,
      message: response.ok
        ? "The server returned an empty response. Please retry."
        : `The server request failed (HTTP ${response.status}). Please retry or sign in again.`,
    };
  }

  try {
    return JSON.parse(body) as ApiResponse;
  } catch {
    return {
      ok: false,
      message: response.ok
        ? "The server returned an invalid response. Please retry."
        : `The server request failed (HTTP ${response.status}). Please retry or sign in again.`,
    };
  }
}
