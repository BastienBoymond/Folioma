export function authRedirect(requested: string | null): string {
  return requested?.startsWith("/") &&
    !requested.startsWith("//") &&
    !/[\\\u0000-\u0020\u007f]/.test(requested)
    ? requested
    : "/dashboard";
}
