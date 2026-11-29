import React, { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { Platform } from "react-native";
import * as Linking from "expo-linking";
import { authClient, clearAuthTokens } from "@/lib/auth";

interface User {
  id: string;
  email: string;
  name?: string;
  image?: string;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string, name?: string) => Promise<void>;
  signInWithApple: () => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  fetchUser: () => Promise<void>;
  deleteAccount: (password?: string) => Promise<void>;
  hasPassword: () => Promise<boolean>;
  requestPasswordReset: (email: string) => Promise<void>;
  resetPassword: (token: string, newPassword: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchUser();

    // Native OAuth comes back through the deep link; refresh the session then.
    const subscription = Linking.addEventListener("url", () => {
      fetchUser();
    });

    const intervalId = setInterval(fetchUser, 5 * 60 * 1000);

    return () => {
      subscription.remove();
      clearInterval(intervalId);
    };
  }, []);

  const fetchUser = async () => {
    try {
      // The bearer is stored by authClient's `onSuccess` hook (lib/auth.ts)
      // from the `set-auth-jwt` header this call brings back. Do NOT store
      // session.data.session.token: that is the session id and the
      // api-service's JWKS verifier rejects it.
      const session = await authClient.getSession();
      if (session?.data?.user) {
        setUser(session.data.user as User);
      } else if (!session?.error || session.error.status === 401) {
        // Signed out for real. A 5xx, 402 or network error says nothing about
        // the session, and on web the stored token is the only credential.
        setUser(null);
        await clearAuthTokens();
      }
    } catch (error) {
      console.error("Failed to fetch user:", error);
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  const signInWithEmail = async (email: string, password: string) => {
    const { error } = await authClient.signIn.email({ email, password });
    if (error) throw new Error(error.message || "Sign in failed");
    await fetchUser();
  };

  const signUpWithEmail = async (email: string, password: string, name?: string) => {
    const { error } = await authClient.signUp.email({ email, password, name: name ?? "" });
    if (error) throw new Error(error.message || "Sign up failed");
    await fetchUser();
  };

  const signInWithSocial = async (provider: "apple" | "google") => {
    // Web: a popup on the auth host, since a redirect loses the OAuth state
    // cookie to partitioning. Nothing may be awaited before it, or the browser
    // blocks the popup. Native: in-app browser, back through the deep link.
    const { error } =
      Platform.OS === "web"
        ? await authClient.signIn.popup({ provider })
        : await authClient.signIn.social({ provider, callbackURL: "expobase://auth-callback" });
    if (error) throw new Error(error.message || "Social sign in failed");
    await fetchUser();
  };

  const signInWithGoogle = () => signInWithSocial("google");

  const signInWithApple = async () => {
    if (Platform.OS !== "ios") return signInWithSocial("apple");
    // Native Apple Sign In on iOS: the system Face ID / password sheet.
    const AppleAuthentication = require("expo-apple-authentication");
    let credential;
    try {
      credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });
    } catch (e: any) {
      if (e?.code === "ERR_REQUEST_CANCELED") return;
      throw e;
    }
    if (!credential.identityToken) {
      throw new Error("No identity token received from Apple");
    }
    const { error } = await authClient.signIn.social({
      provider: "apple",
      idToken: { token: credential.identityToken },
    });
    if (error) throw new Error(error.message || "Apple sign in failed");
    await fetchUser();
  };

  // The email links to the auth host, which sends the browser on to this
  // redirect with ?token=… (the app's own deep link on a phone).
  const requestPasswordReset = async (email: string) => {
    const redirectTo =
      Platform.OS === "web" ? `${window.location.origin}/reset-password` : Linking.createURL("reset-password");
    const { error } = await authClient.requestPasswordReset({ email, redirectTo });
    if (error) throw new Error(error.message || "Could not send the reset email");
  };

  const resetPassword = async (token: string, newPassword: string) => {
    const { error } = await authClient.resetPassword({ token, newPassword });
    if (error) throw new Error(error.message || "Could not reset the password");
  };

  const hasPassword = async () => {
    const { data } = await authClient.listAccounts();
    return !data || data.some((a: { providerId: string }) => a.providerId === "credential");
  };

  const signOut = async () => {
    try {
      await authClient.signOut();
    } catch (error) {
      console.error("Sign out failed (API):", error);
    } finally {
      setUser(null);
      await clearAuthTokens();
    }
  };

  // Google and Apple accounts have no password; their sign-in must be recent instead.
  const deleteAccount = async (password?: string) => {
    const { error } = await authClient.deleteUser(password ? { password } : {});
    if (error) throw new Error(error.message || "Could not delete the account");
    setUser(null);
    await clearAuthTokens();
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, signInWithEmail, signUpWithEmail, signInWithApple, signInWithGoogle, signOut, fetchUser, deleteAccount, hasPassword, requestPasswordReset, resetPassword }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
}
