import {ErrorCode} from '@plunk/types';
import type {input as ZodInput, ZodType, ZodTypeDef} from 'zod';

import {getActiveProjectId} from './activeProject';
import {API_URI} from './constants';

interface Json {
  [x: string]: string | number | boolean | Date | Json | JsonArray;
}

type JsonArray = (string | number | boolean | Date | Json | JsonArray)[];

type TypedSchema = ZodType<unknown, ZodTypeDef, unknown>;

interface ApiResponse {
  message?: string;
  error?: {
    message?: string;
    code?: string;
    [key: string]: unknown;
  };

  [key: string]: unknown;
}

/** A failed API call. `code` is the API's error code (e.g. STEP_UP_REQUIRED), when it sent one. */
export class ApiError extends Error {
  public constructor(
    message: string,
    public readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** The message of a failed request, or `fallback` when it has none to show. */
export function errorText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

/** As `errorText`, for a link from an email: the API calls a spent one an invalid "token", which means nothing to people. */
export function emailLinkErrorText(error: unknown, expiredText: string): string {
  const text = errorText(error, 'Something went wrong. Try again.');
  return /token/i.test(text) ? expiredText : text;
}

type Method = 'GET' | 'PUT' | 'POST' | 'DELETE' | 'PATCH';

async function request<T>(method: Method, path: string, body?: BodyInit, contentType?: string): Promise<T> {
  const headers: Record<string, string> = {};
  if (contentType) {
    headers['Content-Type'] = contentType;
  }
  const activeProjectId = getActiveProjectId();
  if (activeProjectId) {
    headers['X-Project-Id'] = activeProjectId;
  }

  const response = await fetch(path.startsWith('http') ? path : API_URI + path, {
    method,
    body,
    headers,
    credentials: 'include',
  });

  // Handle 204 No Content responses (no body to parse)
  if (response.status === 204) {
    return {} as T;
  }

  const res = (await response.json()) as ApiResponse;

  if (response.status >= 400) {
    if (
      res.error?.code === ErrorCode.EMAIL_VERIFICATION_REQUIRED &&
      typeof window !== 'undefined' &&
      !window.location.href.includes('/auth/verify-email')
    ) {
      window.location.href = '/auth/verify-email';
    }

    throw new ApiError(res.error?.message ?? res.message ?? 'Something went wrong!', res.error?.code);
  }

  return res as T;
}

export const network = {
  fetch<T, Schema extends TypedSchema | void = void>(
    method: Method,
    path: string,
    body?: Schema extends TypedSchema ? ZodInput<Schema> : never,
  ): Promise<T> {
    return body ? request(method, path, JSON.stringify(body), 'application/json') : request(method, path);
  },

  /** Sends multipart/form-data. The browser sets that content type itself, with the boundary. */
  upload<T>(method: 'POST' | 'PUT' | 'PATCH', path: string, formData: FormData): Promise<T> {
    return request(method, path, formData);
  },
};
