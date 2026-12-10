import {
  SupabaseAuthRepository,
} from "./supabase.auth.repository";

class AuthService {

  private repository =
    new SupabaseAuthRepository();

  signIn(
    email: string,
    password: string,
  ) {
    return this.repository.signIn(
      email,
      password,
    );
  }

  requestInvitationSignInLink(
    email: string,
    redirectTo: string,
  ) {
    return this.repository.requestInvitationSignInLink(email, redirectTo);
  }

  signUp(
    email: string,
    password: string,
  ) {
    return this.repository.signUp(
      email,
      password,
    );
  }

  signOut() {
    return this.repository.signOut();
  }

  getSession() {
    return this.repository.getSession();
  }

  getLoginDestination(
    authUserId: string,
  ) {
    return this.repository.getLoginDestination(
      authUserId,
    );
  }
}

export const authService =
  new AuthService();
