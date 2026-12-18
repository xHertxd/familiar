function base64UrlToBuffer(b64url: string): ArrayBuffer {
  const padded = b64url.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (b64url.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes.buffer;
}

function bufferToBase64Url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function isWebAuthnSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.PublicKeyCredential !== "undefined" &&
    Boolean(navigator.credentials)
  );
}

type RawDescriptor = { id: string; type: PublicKeyCredentialType; transports?: AuthenticatorTransport[] };

function explainWebAuthnError(err: unknown, fallback: string): Error {
  if (err instanceof DOMException) {
    if (err.name === "NotAllowedError") {
      return new Error("Passkey prompt was cancelled or timed out.");
    }
    if (err.name === "InvalidStateError") {
      return new Error("A passkey is already registered on this device.");
    }
    if (err.name === "SecurityError") {
      return new Error(
        "Passkeys require HTTPS or http://localhost (IP addresses like 127.0.0.1 are blocked by browsers)."
      );
    }
    if (err.message) return new Error(err.message);
  }
  return err instanceof Error ? err : new Error(fallback);
}

export async function createPasskeyCredential(optionsJson: Record<string, unknown>): Promise<Record<string, unknown>> {
  const publicKey: PublicKeyCredentialCreationOptions = {
    ...(optionsJson as unknown as PublicKeyCredentialCreationOptions),
    challenge: base64UrlToBuffer(optionsJson.challenge as string),
    user: {
      ...(optionsJson.user as { name: string; displayName: string; id: string }),
      id: base64UrlToBuffer((optionsJson.user as { id: string }).id),
    },
    excludeCredentials: ((optionsJson.excludeCredentials as RawDescriptor[] | undefined) || []).map((c) => ({
      ...c,
      id: base64UrlToBuffer(c.id),
    })),
  };

  let cred: PublicKeyCredential | null = null;
  try {
    cred = (await navigator.credentials.create({ publicKey })) as PublicKeyCredential | null;
  } catch (err) {
    throw explainWebAuthnError(err, "Passkey registration failed.");
  }
  if (!cred) {
    throw new Error("Passkey setup was cancelled.");
  }
  const resp = cred.response as AuthenticatorAttestationResponse;
  const rawIdB64 = bufferToBase64Url(cred.rawId);
  return {
    id: rawIdB64 || cred.id,
    rawId: rawIdB64,
    type: cred.type,
    response: {
      clientDataJSON: bufferToBase64Url(resp.clientDataJSON),
      attestationObject: bufferToBase64Url(resp.attestationObject),
    },
  };
}

export async function getPasskeyAssertion(optionsJson: Record<string, unknown>): Promise<Record<string, unknown>> {
  const publicKey: PublicKeyCredentialRequestOptions = {
    ...(optionsJson as unknown as PublicKeyCredentialRequestOptions),
    challenge: base64UrlToBuffer(optionsJson.challenge as string),
    allowCredentials: ((optionsJson.allowCredentials as RawDescriptor[] | undefined) || []).map((c) => ({
      ...c,
      id: base64UrlToBuffer(c.id),
    })),
  };

  let cred: PublicKeyCredential | null = null;
  try {
    cred = (await navigator.credentials.get({ publicKey })) as PublicKeyCredential | null;
  } catch (err) {
    throw explainWebAuthnError(err, "Passkey sign-in failed.");
  }
  if (!cred) {
    throw new Error("Passkey unlock was cancelled.");
  }
  const resp = cred.response as AuthenticatorAssertionResponse;
  const rawIdB64 = bufferToBase64Url(cred.rawId);
  return {
    id: rawIdB64 || cred.id,
    rawId: rawIdB64,
    type: cred.type,
    response: {
      clientDataJSON: bufferToBase64Url(resp.clientDataJSON),
      authenticatorData: bufferToBase64Url(resp.authenticatorData),
      signature: bufferToBase64Url(resp.signature),
      userHandle: resp.userHandle ? bufferToBase64Url(resp.userHandle) : null,
    },
  };
}
