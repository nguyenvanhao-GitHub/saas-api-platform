import { Schemas } from '../api';

export type User = Schemas['UserResponse'];
export type MemberRole = Schemas['OrganizationSummaryResponse']['role'];
export type OrganizationSummary = Schemas['OrganizationSummaryResponse'];
/** An organization in the switcher; `current` marks the one the session acts in. */
export type MyOrganization = Schemas['MyOrganizationResponse'];
/** An organization as a platform administrator sees it. */
export type AdminOrganization = Schemas['AdminOrganizationResponse'];

/** Response of login / register / refresh / switch-organization / change-password. */
export type AuthSession = Schemas['AuthSessionResponse'];

/** Where else an account can come from. */
export type OAuthProvider = Schemas['OAuthProvidersResponse']['providers'][number];

/** The active organization with its people; `user` is empty until an invitation is accepted. */
export type Team = Schemas['TeamResponse'];
export type TeamMember = Schemas['TeamMemberResponse'];
export type TeamInviteDto = Schemas['InviteMemberDto'];
