export type SetupState = "loading" | "invite" | "password" | "complete" | "error";

export function resolveAdminSetupState(
  hasSession: boolean,
  passwordRecoveryDetected: boolean,
): SetupState {
  return hasSession || passwordRecoveryDetected ? "password" : "invite";
}
