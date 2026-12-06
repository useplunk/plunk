import type {Role} from '@plunk/db';

export interface MemberWithEmail {
  userId: string;
  email: string;
  role: Role;
  createdAt: Date;
}

export interface OwnerInfo {
  userId: string;
  email: string;
}

export interface DisabledProjectInfo {
  hasDisabledProject: boolean;
  disabledProjectNames: string[];
}
