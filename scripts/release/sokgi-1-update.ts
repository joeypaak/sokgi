/**
 * Prints latest.json, the file in which Sokgi 1 (built with Tauri) looks for a
 * newer version. Through it, Sokgi 1 updates itself to Sokgi 2 on Macs with
 * Apple silicon. Sokgi 2 doesn't read it; see internal/desktop/updater.go.
 *
 *   bun scripts/release/sokgi-1-update.ts <version> <signature-file>
 */
const [version, signatureFile] = process.argv.slice(2);
if (!version || !signatureFile) {
  console.error('usage: sokgi-1-update.ts <version> <signature-file>');
  process.exit(2);
}

const release = `https://github.com/joeypaak/sokgi/releases`;
const mac = {
  signature: (await Bun.file(signatureFile).text()).trim(),
  url: `${release}/download/v${version}/Sokgi_${version}_aarch64.app.tar.gz`,
};
console.log(
  JSON.stringify(
    {
      version,
      notes: `See ${release}/tag/v${version}`,
      pub_date: new Date().toISOString(),
      platforms: { 'darwin-aarch64': mac, 'darwin-aarch64-app': mac },
    },
    null,
    2,
  ),
);
