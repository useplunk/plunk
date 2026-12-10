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

	/** The secret key that authenticated the request. Absent for dashboard sessions and the public key. */
	apiKeyId?: string;

	/** What that secret key may do. Absent for dashboard sessions and the public key. */
	permissions?: ApiKeyGrant;

	/** Verified sending domains the key is limited to; null when it may send from any. */
	domainRestriction?: ApiKeyDomainRestriction | null;
}

export interface ApiKeyGrant {
	fullAccess: boolean;
	/** resource -> level; see API_KEY_RESOURCES in @plunk/shared */
	permissions: Partial<Record<string, 'read' | 'write'>>;
}

export interface ApiKeyDomainRestriction {
	domainIds: string[];
}

export function isJwtAuth(auth: AuthResponse): auth is AuthResponse & {userId: string} {
	return auth.type === 'jwt' && !!auth.userId;
}

export function isApiKeyAuth(auth: AuthResponse): auth is AuthResponse & {userId: undefined} {
	return auth.type === 'apiKey';
}
