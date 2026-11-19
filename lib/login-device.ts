export type LoginDeviceMetadata = {
  deviceType: "Desktop" | "Mobile" | "Tablet";
  deviceBrand?: string;
  deviceModel?: string;
  deviceDescription?: string;
  operatingSystem?: string;
  browser?: string;
  browserVersion?: string;
  ipAddress?: string;
};

function versionMatch(userAgent: string, expression: RegExp) {
  return userAgent.match(expression)?.[1]?.replace(/_/g, ".");
}

export function parseLoginDevice(userAgent: string, modelHint?: string | null, platformHint?: string | null, platformVersionHint?: string | null): LoginDeviceMetadata {
  const ua = userAgent.slice(0, 2048);
  const tablet = /iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua));
  const mobile = !tablet && /Mobile|iPhone|iPod|Windows Phone|BlackBerry|IEMobile/i.test(ua);
  let deviceDescription: string | undefined;
  let deviceBrand: string | undefined;
  let deviceModel: string | undefined;
  const hintedModel = modelHint?.trim().replace(/^"|"$/g, "");
  if (hintedModel && hintedModel !== "?" && hintedModel.length <= 80) deviceModel = hintedModel;
  else {
    const androidModel = ua.match(/Android[^;)]*;\s*([^;)]+?)(?:\s+Build\/[^;)]+)?\s*\)/i)?.[1]?.trim();
    if (androidModel && !/^(?:wv|mobile|tablet|linux|u)$/i.test(androidModel) && androidModel.length <= 80 && /[0-9]/.test(androidModel)) deviceModel = androidModel;
  }
  if (/iPad/i.test(ua)) { deviceDescription = "iPad"; deviceBrand = "Apple"; }
  else if (/iPhone/i.test(ua)) { deviceDescription = "iPhone"; deviceBrand = "Apple"; }
  else if (/iPod/i.test(ua)) { deviceDescription = "iPod touch"; deviceBrand = "Apple"; }
  else if (tablet) deviceDescription = "Tablet";
  else if (mobile) deviceDescription = deviceModel ?? "Mobile device";
  else if (/Macintosh|Mac OS X/i.test(ua)) { deviceDescription = "Mac"; deviceBrand = "Apple"; }
  if (deviceModel && /^(?:SM-|GT-|SCH-|SPH-)/i.test(deviceModel)) deviceBrand = "Samsung";
  else if (deviceModel && /^CPH/i.test(deviceModel)) deviceBrand = "OPPO";
  else if (deviceModel && /^RMX/i.test(deviceModel)) deviceBrand = "realme";
  else if (deviceModel && /^(?:M\d{4}|Redmi|Mi\s)/i.test(deviceModel)) deviceBrand = "Xiaomi";
  else if (deviceModel && /^Pixel\s/i.test(deviceModel)) deviceBrand = "Google";
  else if (deviceModel && /^OnePlus\s/i.test(deviceModel)) deviceBrand = "OnePlus";
  if (deviceModel && !deviceDescription) deviceDescription = deviceModel;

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
  if (!operatingSystem && platformHint) {
    const platform = platformHint.replace(/^"|"$/g, "").trim();
    const platformNames: Record<string, string> = { Windows: "Windows", macOS: "macOS", Android: "Android", "Chrome OS": "ChromeOS", Linux: "Linux" };
    operatingSystem = platformNames[platform];
    const version = platformVersionHint?.replace(/^"|"$/g, "").trim();
    if (operatingSystem && version && /^[\d.]{1,24}$/.test(version) && version !== "0.0.0") osVersion = version;
  }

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
    ...(deviceBrand ? { deviceBrand } : {}),
    ...(deviceModel ? { deviceModel } : {}),
    ...(deviceDescription ? { deviceDescription } : {}),
    ...(operatingSystem ? { operatingSystem: osVersion ? `${operatingSystem} ${osVersion}` : operatingSystem } : {}),
    ...(browser ? { browser, browserVersion } : {}),
  };
}
