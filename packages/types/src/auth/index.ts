/**
 * Authentication response data attached to Express Response.locals
 * Contains authentication context for the current request
 */
export interface AuthResponse {
	/** Authentication method used (JWT cookie or API key) */
	type: 'jwt' | 'apiKey';

	/** User ID (only present for JWT authentication) */
	userId?: string;

	projectId: string;
}

export function isJwtAuth(auth: AuthResponse): auth is AuthResponse & {userId: string} {
	return auth.type === 'jwt' && !!auth.userId;
}

export function isApiKeyAuth(auth: AuthResponse): auth is AuthResponse & {userId: undefined} {
	return auth.type === 'apiKey';
}
