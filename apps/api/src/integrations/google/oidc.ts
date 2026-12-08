import * as client from "openid-client";
import type { Env } from "../../config/env.js";

export interface OidcClaims {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
  picture: string | null;
}

export interface OidcProvider {
  createAuthRequest(params: { promptLogin?: boolean }): Promise<{
    authorizationUrl: string;
    state: string;
    nonce: string;
    codeVerifier: string;
  }>;
  exchangeCallback(params: {
    callbackUrl: URL;
    expectedState: string;
    expectedNonce: string;
    codeVerifier: string;
  }): Promise<OidcClaims>;
}

export class GoogleOidcProvider implements OidcProvider {
  private configPromise: Promise<client.Configuration> | null = null;

  constructor(private readonly env: Env) {}

  private getConfig(): Promise<client.Configuration> {
    if (!this.env.GOOGLE_CLIENT_ID || !this.env.GOOGLE_CLIENT_SECRET) {
      throw new Error("Google OAuth credentials are not configured");
    }
    if (!this.configPromise) {
      this.configPromise = client.discovery(
        new URL("https://accounts.google.com"),
        this.env.GOOGLE_CLIENT_ID,
        this.env.GOOGLE_CLIENT_SECRET,
      );
    }
    return this.configPromise;
  }

  async createAuthRequest(params: { promptLogin?: boolean } = {}) {
    const config = await this.getConfig();
    const codeVerifier = client.randomPKCECodeVerifier();
    const codeChallenge = await client.calculatePKCECodeChallenge(codeVerifier);
    const state = client.randomState();
    const nonce = client.randomNonce();

    const authParams: Record<string, string> = {
      redirect_uri: this.env.GOOGLE_REDIRECT_URI,
      scope: "openid email profile",
      code_challenge: codeChallenge,
      code_challenge_method: "S256",
      state,
      nonce,
    };
    if (params.promptLogin) {
      authParams.prompt = "login";
      authParams.max_age = "0";
    }

    const url = client.buildAuthorizationUrl(config, authParams);
    return {
      authorizationUrl: url.href,
      state,
      nonce,
      codeVerifier,
    };
  }

  async exchangeCallback(params: {
    callbackUrl: URL;
    expectedState: string;
    expectedNonce: string;
    codeVerifier: string;
  }): Promise<OidcClaims> {
    const config = await this.getConfig();
    const tokens = await client.authorizationCodeGrant(
      config,
      params.callbackUrl,
      {
        pkceCodeVerifier: params.codeVerifier,
        expectedState: params.expectedState,
        expectedNonce: params.expectedNonce,
      },
    );
    const claims = tokens.claims();
    if (!claims) {
      throw new Error("Google ID token claims missing");
    }
    const email = typeof claims.email === "string" ? claims.email : "";
    const emailVerified = claims.email_verified === true;
    return {
      sub: String(claims.sub),
      email,
      emailVerified,
      name: typeof claims.name === "string" ? claims.name : null,
      picture: typeof claims.picture === "string" ? claims.picture : null,
    };
  }
}
