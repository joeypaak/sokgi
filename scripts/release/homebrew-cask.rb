cask "sokgi" do
  version "{{version}}"
  sha256 "{{sha256}}"

  url "https://github.com/joeypaak/sokgi/releases/download/v#{version}/Sokgi_#{version}_aarch64.dmg"
  name "Sokgi"
  desc "Local-first live transcription"
  homepage "https://sokgi.paak.sh"

  # The app updates itself; brew leaves it alone unless run with --greedy.
  auto_updates true
  depends_on arch: :arm64
  depends_on macos: ">= :ventura"

  app "Sokgi.app"

  # Sokgi is not signed with an Apple Developer ID yet, so Gatekeeper would
  # report the downloaded app as damaged.
  postflight do
    system_command "/usr/bin/xattr",
                   args: ["-dr", "com.apple.quarantine", "#{appdir}/Sokgi.app"]
  end

  zap trash: [
    "~/Library/Application Support/sh.paak.sokgi",
    "~/Library/Caches/sh.paak.sokgi",
    "~/Library/WebKit/sh.paak.sokgi",
  ]
end
