/**
 * Where a link to a sport goes: its site, or its dev server when this page is on one (dev addresses
 * have a port, the real ones don't), so switching works the same before a deploy.
 */
export function sportUrl({ url, devPort }: { url: string; devPort: number }): string {
  return location.port ? `http://${location.hostname}:${devPort}` : url;
}
