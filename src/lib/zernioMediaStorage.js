import { base44 } from "@/api/base44Client";

const MAX_PRIVATE_MEDIA_BYTES = 100 * 1024 * 1024;
const SIGNED_URL_TTL_SECONDS = 15 * 60;

/**
 * Sube el archivo al almacenamiento privado de Base44 y genera una URL temporal
 * para que Zernio/Meta pueda descargarlo. Nunca usa UploadPublicFile.
 * El file_uri es la referencia que debe conservarse; la signed_url no se persiste.
 */
export async function subirMediaPrivadaZernio(file) {
  if (!(file instanceof File)) {
    throw new Error("Selecciona un archivo válido.");
  }
  if (!file.size || file.size > MAX_PRIVATE_MEDIA_BYTES) {
    throw new Error("El archivo está vacío o supera el límite interno de 100 MB.");
  }

  const upload = await base44.integrations.Core.UploadPrivateFile({ file });
  const fileUri = String(upload?.file_uri || "");
  if (!fileUri) {
    throw new Error("Base44 no devolvió la referencia privada del archivo.");
  }

  const signed = await base44.integrations.Core.CreateFileSignedUrl({
    file_uri: fileUri,
    expires_in: SIGNED_URL_TTL_SECONDS,
  });
  const signedUrl = String(signed?.signed_url || "");
  if (!/^https:\/\//i.test(signedUrl)) {
    throw new Error("Base44 no pudo generar una URL temporal segura para el archivo.");
  }

  return {
    file_uri: fileUri,
    signed_url: signedUrl,
    expires_in: SIGNED_URL_TTL_SECONDS,
    filename: String(file.name || "").slice(0, 200),
    mime_type: String(file.type || "").slice(0, 120),
    size_bytes: file.size,
  };
}
