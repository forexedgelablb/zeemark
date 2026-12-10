export interface FirstAdminClaimInput {
  email: string;
  allowedEmail: string;
  emailConfirmed: boolean;
  invitationRequested: boolean;
  userId: string;
  alreadyClaimedBy: string | null;
  existingAdminUserId: string | null;
}

export function canClaimFirstAdmin(input: FirstAdminClaimInput): boolean {
  const email = input.email.trim().toLowerCase();
  const allowedEmail = input.allowedEmail.trim().toLowerCase();
  return email.length > 0
    && email === allowedEmail
    && input.emailConfirmed
    && input.invitationRequested
    && input.userId.length > 0
    && (input.alreadyClaimedBy === null || input.alreadyClaimedBy === input.userId)
    && (input.existingAdminUserId === null || input.existingAdminUserId === input.userId);
}
