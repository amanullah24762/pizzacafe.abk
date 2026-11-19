export type LoginDeviceMetadata = {
  deviceType: "Desktop" | "Mobile" | "Tablet";
  deviceDescription?: string;
  operatingSystem?: string;
  browser?: string;
  browserVersion?: string;
};

function versionMatch(userAgent: string, expression: RegExp) {
  return userAgent.match(expression)?.[1]?.replace(/_/g, ".");
}

export function parseLoginDevice(userAgent: string): LoginDeviceMetadata {
  const ua = userAgent.slice(0, 2048);
  const tablet = /iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua));
  const mobile = !tablet && /Mobile|iPhone|iPod|Windows Phone|BlackBerry|IEMobile/i.test(ua);
  let deviceDescription: string | undefined;
  if (/iPad/i.test(ua)) deviceDescription = "iPad";
  else if (/iPhone/i.test(ua)) deviceDescription = "iPhone";
  else if (/iPod/i.test(ua)) deviceDescription = "iPod touch";
  else if (tablet) deviceDescription = "Tablet";
  else if (mobile) deviceDescription = "Mobile device";

  let operatingSystem: string | undefined;
  let osVersion: string | undefined;
  let match: RegExpMatchArray | null;
  if ((match = ua.match(/Windows NT ([\d.]+)/i))) {
    const windowsNames: Record<string, string> = { "10.0": "Windows 10/11", "6.3": "Windows 8.1", "6.2": "Windows 8", "6.1": "Windows 7" };
    operatingSystem = windowsNames[match[1]] ?? "Windows";
    osVersion = match[1];
  } else if ((match = ua.match(/Android[\s/]([\d.]+)/i))) {
    operatingSystem = "Android"; osVersion = match[1];
  } else if ((match = ua.match(/(?:iPhone OS|CPU OS) ([\d_]+)/i))) {
    operatingSystem = "iOS"; osVersion = match[1].replace(/_/g, ".");
  } else if ((match = ua.match(/Mac OS X ([\d_\.]+)/i))) {
    operatingSystem = "macOS"; osVersion = match[1].replace(/_/g, ".");
  } else if ((match = ua.match(/CrOS [^ ]+ ([\d.]+)/i))) {
    operatingSystem = "ChromeOS"; osVersion = match[1];
  } else if (/Linux/i.test(ua)) operatingSystem = "Linux";

  let browser: string | undefined;
  let browserVersion: string | undefined;
  const browsers: Array<[string, RegExp]> = [
    ["Microsoft Edge", /(?:EdgA?|EdgiOS|Edge)\/([\d.]+)/i],
    ["Opera", /(?:OPR|Opera)\/([\d.]+)/i],
    ["Samsung Internet", /SamsungBrowser\/([\d.]+)/i],
    ["Firefox", /(?:Firefox|FxiOS)\/([\d.]+)/i],
    ["Chrome", /(?:Chrome|CriOS)\/([\d.]+)/i],
    ["Internet Explorer", /(?:MSIE\s|rv:)([\d.]+).*Trident/i],
    ["Safari", /Version\/([\d.]+).*Safari/i],
  ];
  for (const [name, expression] of browsers) {
    browserVersion = versionMatch(ua, expression);
    if (browserVersion) { browser = name; break; }
  }

  return {
    deviceType: tablet ? "Tablet" : mobile ? "Mobile" : "Desktop",
    ...(deviceDescription ? { deviceDescription } : {}),
    ...(operatingSystem ? { operatingSystem: osVersion ? `${operatingSystem} ${osVersion}` : operatingSystem } : {}),
    ...(browser ? { browser, browserVersion } : {}),
  };
}
