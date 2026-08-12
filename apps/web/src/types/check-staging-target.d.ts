declare module '*check-staging-target.mjs' {
  export function validateStagingEnvironment(
    environment: Record<string, string | undefined>,
    runtime?: { nodeVersion?: string; packageManager?: string },
  ): string[];
}
