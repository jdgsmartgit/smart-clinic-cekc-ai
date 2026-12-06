import { normalizarConversacion } from "./zernioApi.ts";

Deno.test("avatar: normaliza participantPicture como URL HTTPS", () => {
  const result = normalizarConversacion({ id: "c1", platform: "whatsapp", participantPicture: "https://cdn.example/contact.jpg" });
  if (result.contacto_avatar !== "https://cdn.example/contact.jpg") throw new Error("No conservó participantPicture");
});

Deno.test("avatar: admite alias camelCase y snake_case", () => {
  const cases = [
    { participantPictureUrl: "https://cdn.example/a.jpg" },
    { participant_picture_url: "https://cdn.example/b.jpg" },
    { avatarUrl: "https://cdn.example/c.jpg" },
    { profilePictureUrl: "https://cdn.example/d.jpg" },
    { contact: { avatarUrl: "https://cdn.example/e.jpg" } },
  ];
  for (const input of cases) {
    const result = normalizarConversacion({ id: "c1", platform: "whatsapp", ...input });
    if (!result.contacto_avatar.startsWith("https://cdn.example/")) throw new Error(`No extrajo avatar de ${JSON.stringify(input)}`);
  }
});

Deno.test("avatar: rechaza URL no HTTPS y valores no string", () => {
  const result = normalizarConversacion({ id: "c1", platform: "whatsapp", participantPicture: "http://inseguro.example/a.jpg", avatarUrl: 123 });
  if (result.contacto_avatar !== "") throw new Error("Aceptó un avatar no seguro");
});

Deno.test("avatar: no excede 2000 caracteres", () => {
  const url = `https://cdn.example/${"a".repeat(2500)}`;
  const result = normalizarConversacion({ id: "c1", platform: "whatsapp", participantPicture: url });
  if (result.contacto_avatar.length !== 2000) throw new Error("No limitó la longitud del avatar");
});
