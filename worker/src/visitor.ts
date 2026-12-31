import { readSession, type Scope } from "../../site/src/session";

/** The same secrets as the portfolio-site Worker, which signs the cookie. */
export interface VisitorEnv {
  SESSION_SECRET?: string;
  PORTFOLIO_PASSWORD?: string;
}

/** What the visitor's cookie opens; null when signed out or when the secrets are not set yet. */
export async function visitorScope(request: Request, env: VisitorEnv): Promise<Scope | null> {
  const { SESSION_SECRET, PORTFOLIO_PASSWORD } = env;
  if (!SESSION_SECRET || !PORTFOLIO_PASSWORD) return null;
  return readSession(request, { SESSION_SECRET, PORTFOLIO_PASSWORD });
}
