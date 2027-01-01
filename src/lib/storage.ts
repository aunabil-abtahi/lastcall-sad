import crypto from "crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { validateUploadFile } from "./validators";

function getServiceClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function verifyMagicBytes(buffer: Buffer, mimeType: string): boolean {
  const mime = mimeType.toLowerCase().trim();
  if (mime === "image/jpeg") {
    return (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    );
  }
  if (mime === "image/png") {
    return (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }
  if (mime === "image/webp") {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  if (mime === "application/pdf") {
    return buffer.length >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-";
  }
  if (mime === "image/avif") {
    return (
      buffer.length >= 12 &&
      buffer.subarray(4, 8).toString("ascii") === "ftyp" &&
      ["avif", "avis"].includes(buffer.subarray(8, 12).toString("ascii"))
    );
  }
  return false;
}

/** Uploads must fail loudly: reporting success for a file nobody stored loses evidence. */
function requireServiceClient(): SupabaseClient {
  const client = getServiceClient();
  if (!client) {
    throw Object.assign(new Error("File uploads are not available on this server right now."), {
      httpStatus: 503,
      code: "STORAGE_NOT_CONFIGURED",
    });
  }
  return client;
}

function sanitizeFileName(name: string): string {
  const base = name.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
  return base.slice(0, 80) || "upload";
}

export async function uploadPublicMedia(params: {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  folder?: string;
}): Promise<{ publicUrl: string; storagePath: string }> {
  const validation = validateUploadFile(params.mimeType, params.buffer.byteLength, "public-media");
  if (!validation.valid) {
    throw Object.assign(new Error(validation.error), { httpStatus: 400 });
  }
  if (!verifyMagicBytes(params.buffer, params.mimeType)) {
    throw Object.assign(
      new Error("File content does not match the declared MIME type."),
      { httpStatus: 400, code: "INVALID_FILE_SIGNATURE" }
    );
  }

  const folder = params.folder ? params.folder.replace(/^\/+|\/+$/g, "") : "uploads";
  const uniqueName = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}-${sanitizeFileName(params.fileName)}`;
  const storagePath = `${folder}/${uniqueName}`;

  const client = requireServiceClient();
  const { error } = await client.storage
    .from("public-media")
    .upload(storagePath, params.buffer, {
      contentType: params.mimeType,
      upsert: false,
    });

  if (error) {
    throw new Error(`Failed to upload public image: ${error.message}`);
  }

  const { data } = client.storage.from("public-media").getPublicUrl(storagePath);
  return {
    publicUrl: data.publicUrl,
    storagePath,
  };
}

export async function uploadPrivateEvidence(params: {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  folder?: string;
}): Promise<{ storagePath: string }> {
  const validation = validateUploadFile(
    params.mimeType,
    params.buffer.byteLength,
    "private-evidence"
  );
  if (!validation.valid) {
    throw Object.assign(new Error(validation.error), { httpStatus: 400 });
  }
  if (!verifyMagicBytes(params.buffer, params.mimeType)) {
    throw Object.assign(
      new Error("Evidence file content does not match the declared MIME type."),
      { httpStatus: 400, code: "INVALID_FILE_SIGNATURE" }
    );
  }

  const folder = params.folder ? params.folder.replace(/^\/+|\/+$/g, "") : "evidence";
  const uniqueName = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}-${sanitizeFileName(params.fileName)}`;
  const storagePath = `${folder}/${uniqueName}`;

  const client = requireServiceClient();
  const { error } = await client.storage
    .from("private-evidence")
    .upload(storagePath, params.buffer, {
      contentType: params.mimeType,
      upsert: false,
    });

  if (error) {
    throw new Error(`Failed to upload private evidence: ${error.message}`);
  }

  return { storagePath };
}

/**
 * Generates a short-lived signed URL for an authorized Admin/Seller to inspect
 * a file inside the private-evidence bucket (NFR-PRIV-01).
 */
export async function getPrivateEvidenceSignedUrl(
  storagePath: string,
  expiresInSeconds = 180
): Promise<{
  signedUrl: string | null;
  expiresInSeconds: number;
  mode: "signed_url" | "metadata_fallback";
  note?: string;
}> {
  const client = getServiceClient();
  if (!client) {
    return {
      signedUrl: null,
      expiresInSeconds,
      mode: "metadata_fallback",
      note: "File storage is not set up on this server, so the document cannot be opened.",
    };
  }

  const { data, error } = await client.storage
    .from("private-evidence")
    .createSignedUrl(storagePath, expiresInSeconds);

  if (error || !data?.signedUrl) {
    return {
      signedUrl: null,
      expiresInSeconds,
      mode: "metadata_fallback",
      note: "No file is stored for this record. Sample listings do not have real documents.",
    };
  }

  return {
    signedUrl: data.signedUrl,
    expiresInSeconds,
    mode: "signed_url",
  };
}
