import { IntentLink } from "@/components/shell/intent-link";
import { SignOut } from "@/components/shell/sign-out";

import { Demo } from "./demo";

import styles from "./landing.module.css";

export function Landing({ signedIn }: { signedIn: boolean }) {
  return (
    <div className={`${styles.page} landing`}>
      <Demo
        nav={
          <nav className={styles.nav} aria-label="Main">
            <a href="/" className={styles.logo}>
              <svg viewBox="0 0 64 64" aria-hidden="true">
                <rect width="64" height="64" rx="16" fill="#fff" />
                <path fill="#000" d="M19 14h9v36h-9zM28 14h19v9H28zM28 28h13v9H28z" />
              </svg>
              Fieldcut
            </a>
            <div className={styles.links}>
              <a href="https://github.com/udit19199/fieldcut" target="_blank" rel="noreferrer">
                Docs
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path
                    d="M5 11l6-6M6 5h5v5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </a>
              {signedIn ? (
                <SignOut>Sign out</SignOut>
              ) : (
                <>
                  <a href="/signin">Sign in</a>
                  <a href="/signup" className={styles.up}>
                    Sign up
                  </a>
                </>
              )}
            </div>
          </nav>
        }
        hero={
          <div className={styles.hero}>
            <h1>Video, by conversation.</h1>
            <IntentLink href="/create" className={styles.start}>
              Start creating
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path
                  d="M3 8h10M9 4l4 4-4 4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </IntentLink>
          </div>
        }
      />
    </div>
  );
}
