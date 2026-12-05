// Oblige à se connecter avec Google avant d’ouvrir l’application (contrôle fait par le serveur).
// Pour le désactiver : supprimer ce fichier.
import { readSession } from "./_session.js";

const GATED = ["/", "/index.html", "/centre", "/centre.html"];

export async function onRequest({ request, env, next }) {
  const url = new URL(request.url);
  if (!GATED.includes(url.pathname)) return next();
  if (await readSession(env, request)) return next();
  return Response.redirect(url.origin + "/connexion.html?next=" + encodeURIComponent(url.pathname + url.search), 302);
}
