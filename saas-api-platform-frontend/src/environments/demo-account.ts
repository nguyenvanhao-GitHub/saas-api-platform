/** A sign-in shortcut shown on the login page of a demo deployment. */
export interface DemoAccount {
  label: string;
  email: string;
  password: string;
  /** Tailwind text colour of the label. */
  tone: 'brand' | 'emerald' | 'rose';
}
