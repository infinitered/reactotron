import { execFileSync } from "child_process"
import { mkdtempSync, readFileSync, rmSync } from "fs"
import { tmpdir } from "os"
import { join } from "path"

/**
 * Generates throwaway localhost certificates, so that no private key is checked in.
 */
export function createTlsFixtures() {
  const dir = mkdtempSync(join(tmpdir(), "reactotron-tls-"))
  const cert = join(dir, "cert.pem")
  const key = join(dir, "key.pem")
  const encryptedKey = join(dir, "encrypted-key.pem")
  const pfx = join(dir, "server.pfx")
  const passphrase = "test-passphrase"
  const openssl = (...args: string[]) => execFileSync("openssl", args, { stdio: "pipe" })

  openssl(
    ...["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-subj", "/CN=localhost"],
    ...["-keyout", key, "-out", cert]
  )
  openssl("rsa", "-aes256", "-in", key, "-out", encryptedKey, "-passout", `pass:${passphrase}`)
  // LibreSSL defaults to PFX ciphers that current Node versions reject
  openssl(
    ...["pkcs12", "-export", "-keypbe", "AES-256-CBC", "-certpbe", "AES-256-CBC"],
    ...["-inkey", key, "-in", cert, "-out", pfx, "-passout", `pass:${passphrase}`]
  )

  return {
    cert,
    key,
    encryptedKey,
    pfx,
    passphrase,
    ca: readFileSync(cert),
    cleanup: () => rmSync(dir, { recursive: true, force: true }),
  }
}
