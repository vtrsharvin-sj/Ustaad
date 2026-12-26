// Who may use Teacher mode (design decision D6).
// Anything shipped in the bundle is public, so there is no PIN or secret. Teacher mode exists
// only in development builds. `getAccessPolicy` branches on `import.meta.env.DEV` directly so the
// bundler removes the dev policy from production output.

export interface AccessPolicy {
  canUseTeacherMode(): boolean;
}

export const prodAccessPolicy: AccessPolicy = {
  canUseTeacherMode: () => false,
};

export const devAccessPolicy: AccessPolicy = {
  canUseTeacherMode: () => import.meta.env.DEV === true,
};

export function getAccessPolicy(): AccessPolicy {
  return import.meta.env.DEV ? devAccessPolicy : prodAccessPolicy;
}
