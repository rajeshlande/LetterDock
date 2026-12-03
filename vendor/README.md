# Vendored spreadsheet parser

`xlsx-0.20.3.tgz` is the official SheetJS Community Edition package, downloaded from:

`https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`

The tarball is a local `file:` dependency so clean installs do not depend on the SheetJS CDN being reachable. `package-lock.json` records its SHA-512 SRI integrity; `xlsx-0.20.3.SHA512` records the same digest in hex. The package manifest reports version `0.20.3`, Apache-2.0, no runtime dependencies, and no install lifecycle scripts. Its license text is copied to `licenses/SheetJS-CE-0.20.3-LICENSE.txt`.

The GitHub Advisory Database says the npm-registry `xlsx@0.18.5` line has no patched release available there and points to SheetJS's CDN for fixed releases. The official SheetJS advisories identify prototype-pollution fixes in 0.19.3 and ReDoS fixes in 0.20.2. The project uses 0.20.3 from the official source. Re-check the official release notes and advisories before updating this vendored archive.
