import { describe, expect, test } from 'bun:test';
import { classify, platformKeys } from './assets';

describe('classify', () => {
  test.each([
    ['Sokgi_1.2.0_aarch64.app.tar.gz', 'darwin', 'aarch64', 'app'],
    ['Sokgi_1.2.0_x64.app.tar.gz', 'darwin', 'x86_64', 'app'],
    ['Sokgi_1.2.0_amd64.AppImage', 'linux', 'x86_64', 'appimage'],
    ['Sokgi_1.2.0_aarch64.AppImage', 'linux', 'aarch64', 'appimage'],
    ['Sokgi_1.2.0_amd64.deb', 'linux', 'x86_64', 'deb'],
    ['Sokgi_1.2.0_arm64.deb', 'linux', 'aarch64', 'deb'],
    ['Sokgi-1.2.0-1.x86_64.rpm', 'linux', 'x86_64', 'rpm'],
    ['Sokgi-1.2.0-1.aarch64.rpm', 'linux', 'aarch64', 'rpm'],
    ['Sokgi_1.2.0_x64-setup.exe', 'windows', 'x86_64', 'nsis'],
    ['Sokgi_1.2.0_arm64-setup.exe', 'windows', 'aarch64', 'nsis'],
  ])('%s', (name, os, arch, installer) => {
    expect(classify(name)).toEqual({ os, arch, installer } as never);
  });

  test.each(['Sokgi_1.2.0_aarch64.dmg', 'Sokgi_1.2.0_amd64.deb.sig', 'latest.json'])(
    'ignores %s',
    (name) => expect(classify(name)).toBeNull(),
  );
});

test('default installers also get the bare OS-arch key', () => {
  expect(platformKeys({ os: 'linux', arch: 'x86_64', installer: 'appimage' })).toEqual([
    'linux-x86_64-appimage',
    'linux-x86_64',
  ]);
  expect(platformKeys({ os: 'linux', arch: 'x86_64', installer: 'deb' })).toEqual([
    'linux-x86_64-deb',
  ]);
});
