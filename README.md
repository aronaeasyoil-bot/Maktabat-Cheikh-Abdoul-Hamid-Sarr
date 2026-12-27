# Majalis Hamidiya · Cheikh Abdoul Hamid Sarr

Plateforme d'écoute des enseignements : Next.js, React, TypeScript et Postgres, hébergée sur Vercel.

## Développer

```
npm install
cp .env.example .env.local   # CATALOG_KEY, DRIVE_ROOT_FOLDER_ID, CRON_SECRET, MAKTABAT_PGLITE_DIR=.data/pg
npm run dev
```

Sans base de données, le site sert le catalogue et les extraits d'une minute ; les comptes et les abonnements restent fermés.

## Mettre en service

1. **Base Postgres** : renseigner `DATABASE_URL`. Les tables et le catalogue sont créés à la première visite.
2. **Administrateur** : `node --env-file=.env.local scripts/create-admin.ts adresse@exemple.org "Nom"`, puis ouvrir `/admin`. Relancer la commande change le mot de passe et ferme les sessions.
3. **E-mails** : `RESEND_API_KEY` et `RESEND_FROM`.
4. **Wave automatique** : `WAVE_API_KEY`, `WAVE_WEBHOOK_SECRET`, webhook `https://SITE/api/wave/webhook` pour `checkout.session.completed`. À défaut, le QR Code marchand se règle dans l'administration ; chaque paiement est alors vérifié à la main.
5. **Stockage privé** : créer un bucket R2 privé, renseigner les variables `R2_*`, puis `node --env-file=.env.local scripts/migrate-media.ts`. Le script copie les fichiers et convertit les anciens formats (ffmpeg requis). Il reprend où il s'est arrêté.
6. **Domaine** : `SITE_URL`.

## Accès premium

`/api/stream/:id` est la seule porte vers les médias. Sans abonnement actif, le serveur n'envoie que les octets de la première minute. Un abonnement ne s'ouvre que dans `activate()` (`lib/server/pay.ts`), après un événement Wave signé, une vérification auprès de l'API Wave ou la validation d'un administrateur.

Les emplacements des fichiers sont chiffrés dans `server/catalog.json`. Tant que les fichiers restent partagés par lien sur Google Drive, une personne qui possède ce lien peut les ouvrir directement : la protection n'est complète qu'une fois les médias dans R2 et le partage public fermé.

## Synchronisation Google Drive

Chaque nuit, et à la demande dans l'administration. Un dossier devient une collection. Les modifications faites dans l'administration sont conservées, rien n'est supprimé.
