import {API_URI} from './constants';
import {infer as ZodInfer, ZodSchema} from 'zod';

interface Json {
  [x: string]: string | number | boolean | Date | Json | JsonArray;
}

type JsonArray = (string | number | boolean | Date | Json | JsonArray)[];

interface TypedSchema extends ZodSchema {
  _type: unknown;
}

interface ApiResponse {
  message?: string;
  error?: {
    message?: string;
    code?: string;
    [key: string]: unknown;
  };

  [key: string]: unknown;
}

export class network {
  public static async fetch<T, Schema extends TypedSchema | void = void>(
    method: 'GET' | 'PUT' | 'POST' | 'DELETE',
    path: string,
    body?: Schema extends TypedSchema ? ZodInfer<Schema> : never,
  ): Promise<T> {
    const url = path.startsWith('http') ? path : API_URI + path;
    const response = await fetch(url, {
      method,
      body: body && JSON.stringify(body),
      headers: body && {'Content-Type': 'application/json'},
      credentials: 'include',
    });

    const res = (await response.json()) as ApiResponse;

    if (response.status >= 400) {
      const errorMessage = res.error?.message ?? res.message ?? 'Something went wrong!';
      throw new Error(errorMessage);
    }

    return res as T;
  }
}
