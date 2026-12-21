/**
 * Print the Homebrew cask for a published release.
 *
 *   bun scripts/release/homebrew-cask.ts <version> <arm64-dmg-sha256> <x64-dmg-sha256>
 */
const [version, armSha, intelSha] = process.argv.slice(2);
if (!version || !armSha || !intelSha) {
  console.error('usage: homebrew-cask.ts <version> <arm64-sha256> <x64-sha256>');
  process.exit(2);
}

console.log(`cask "sokgi" do
  arch arm: "aarch64", intel: "x64"

  version "${version}"
  sha256 arm:   "${armSha}",
         intel: "${intelSha}"

  url "https://github.com/joeypaak/sokgi/releases/download/v#{version}/Sokgi_#{version}_#{arch}.dmg"
  name "Sokgi"
  desc "Local-first live transcription"
  homepage "https://sokgi.paak.sh"

  # The app updates itself; brew leaves it alone unless run with --greedy.
  auto_updates true
  depends_on macos: ">= :ventura"

  app "Sokgi.app"

  # Sokgi is not signed with an Apple Developer ID yet, so Gatekeeper would
  # report the downloaded app as damaged.
  postflight do
    system_command "/usr/bin/xattr",
                   args: ["-dr", "com.apple.quarantine", "#{appdir}/Sokgi.app"]
  end

  zap trash: [
    "~/Library/Application Support/com.sokgi.app",
    "~/Library/Caches/com.sokgi.app",
    "~/Library/WebKit/com.sokgi.app",
  ]
end`);
