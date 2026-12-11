const path = require('path');
const fs = require('fs');

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return;
  const { rcedit } = require('rcedit');
  const exePath = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.exe`);
  const iconPath = path.resolve(context.packager.projectDir, 'build-assets', 'icon.ico');
  const version = context.packager.appInfo.version || '0.5.0';

  if (!fs.existsSync(exePath) || !fs.existsSync(iconPath)) {
    console.warn('[afterPack] Skipped rcedit: missing exe or icon', { exePath, iconPath });
    return;
  }

  console.log('[afterPack] Embedding icon into', exePath);
  await rcedit(exePath, {
    icon: iconPath,
    'version-string': {
      ProductName: 'Nexo BSL',
      FileDescription: 'Nexo BSL — IDE for 1C:Enterprise (BSL/XML)',
      CompanyName: 'Nexo BSL',
      OriginalFilename: 'Nexo BSL.exe',
    },
    'file-version': version,
    'product-version': version,
  });
  console.log('[afterPack] Icon embedded successfully');
};
