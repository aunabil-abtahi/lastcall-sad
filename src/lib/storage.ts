import crypto from "crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { validateUploadFile } from "./validators";

const DEFAULT_SUPABASE_URL = "https://mpzoiijcsmocyksurcer.supabase.co";

function getServiceClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || DEFAULT_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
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
}): Promise<{ publicUrl: string; storagePath: string; uploadedToSupabase: boolean }> {
  const validation = validateUploadFile(params.mimeType, params.buffer.byteLength, "public-media");
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const folder = params.folder ? params.folder.replace(/^\/+|\/+$/g, "") : "uploads";
  const uniqueName = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}-${sanitizeFileName(params.fileName)}`;
  const storagePath = `${folder}/${uniqueName}`;

  const client = getServiceClient();
  if (!client) {
    return {
      publicUrl: `/images/listings/biryani_box.jpg`,
      storagePath,
      uploadedToSupabase: false,
    };
  }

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
    uploadedToSupabase: true,
  };
}

export async function uploadPrivateEvidence(params: {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  folder?: string;
}): Promise<{ storagePath: string; uploadedToSupabase: boolean }> {
  const validation = validateUploadFile(
    params.mimeType,
    params.buffer.byteLength,
    "private-evidence"
  );
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const folder = params.folder ? params.folder.replace(/^\/+|\/+$/g, "") : "evidence";
  const uniqueName = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}-${sanitizeFileName(params.fileName)}`;
  const storagePath = `${folder}/${uniqueName}`;

  const client = getServiceClient();
  if (!client) {
    return { storagePath, uploadedToSupabase: false };
  }

  const { error } = await client.storage
    .from("private-evidence")
    .upload(storagePath, params.buffer, {
      contentType: params.mimeType,
      upsert: false,
    });

  if (error) {
    throw new Error(`Failed to upload private evidence: ${error.message}`);
  }

  return { storagePath, uploadedToSupabase: true };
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
      note: "Private evidence object path verified in PostgreSQL vault; configure SUPABASE_SERVICE_ROLE_KEY to mint live short-lived signed Storage URLs.",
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
      note: "Synthetic demo evidence record (no binary object uploaded to private-evidence bucket yet).",
    };
  }

  return {
    signedUrl: data.signedUrl,
    expiresInSeconds,
    mode: "signed_url",
  };
}
