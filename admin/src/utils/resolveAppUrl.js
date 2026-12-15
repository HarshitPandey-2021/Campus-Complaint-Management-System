function isLoopbackHost(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  return host === "localhost" || host === "::1" || host.startsWith("127.");
}

export function resolveAppUrl(configuredUrl, currentLocation, isDev) {
  const url = new URL(configuredUrl, currentLocation.origin);
  const configuredHost = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  const currentHostname =
    currentLocation.hostname || new URL(currentLocation.origin).hostname;
  const currentHost = currentHostname.toLowerCase().replace(/^\[|\]$/g, "");

  if (
    isDev &&
    isLoopbackHost(configuredHost) &&
    configuredHost !== currentHost
  ) {
    url.hostname = currentHostname;
  }

  return url.toString();
}
