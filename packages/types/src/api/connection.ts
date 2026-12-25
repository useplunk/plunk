/** An AI app the user connected through the hosted MCP server. Returned by GET /users/@me/connections. */
export interface ConnectedApp {
  id: string;
  name: string;
  /** Includes projects the user joins or creates later. */
  allProjects: boolean;
  /** The allowed projects, when not all of them. */
  projectIds: string[];
  projectNames: string[];
  readOnly: boolean;
  canCreateProjects: boolean;
  createdAt: Date;
  lastUsedAt: Date | null;
}

/** An app waiting for the user's approval, on the dashboard's /connect page. */
export interface ConnectionRequest {
  /** What the app calls itself. Anyone can pick any name. */
  name: string;
  /** The site the app proved it belongs to; null when it only gave a name. */
  verifiedHost: string | null;
  /** The site that receives the access; null for a program on the user's own computer. */
  redirectHost: string | null;
}
