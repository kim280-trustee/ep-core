import type {
  AuthError,
  AuthResponse,
  Session,
} from "@supabase/supabase-js";

export type LoginDestination = "/teacher" | "/learning" | "/parent" | "/school-admin" | null;

export interface AuthRepository {
  signIn(
    email: string,
    password: string,
  ): Promise<AuthResponse>;

  requestInvitationSignInLink(
    email: string,
    redirectTo: string,
  ): Promise<{ error: AuthError | null }>;

  signUp(
    email: string,
    password: string,
  ): Promise<AuthResponse>;

  signOut(): Promise<void>;

  getSession(): Promise<Session | null>;

  getLoginDestination(
    authUserId: string,
  ): Promise<LoginDestination>;
}
