import type {Role} from '@plunk/db';

export interface MemberWithEmail {
  userId: string;
  email: string;
  role: Role;
  createdAt: Date;
}
